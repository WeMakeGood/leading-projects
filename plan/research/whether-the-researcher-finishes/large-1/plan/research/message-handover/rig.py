"""Two "computers" in one container, each on its own LazyFS disk, joined by a link we can break.

A power cut = kill -9 every process of that computer, then make LazyFS throw away
everything written but not fsynced, then start it again.

usage: python3 rig.py {own|naive|naive-killonly|mqtt|mqtt-strict|couch} [points|backlog|chaos|all]
"""
import json, os, random, shutil, signal, socket, subprocess, sys, threading, time, urllib.request

OPTION = sys.argv[1]
MODE = sys.argv[2] if len(sys.argv) > 2 else "all"
KIND = OPTION.split("-")[0]
KILL_ONLY = OPTION.endswith("killonly")
TRIALS = int(os.environ.get("TRIALS", 20 if KIND == "couch" else 30))
CUTS = int(os.environ.get("CUTS", 60 if KIND == "couch" else 100))
BACKLOG = int(os.environ.get("BACKLOG", 1500))
random.seed(int(os.environ.get("SEED", 1)))
APP = {"a": 7001, "b": 7002}
SVC = {"a": 1883, "b": 1884} if KIND == "mqtt" else {"a": 5001, "b": 5002}
LINK = {"b": 9002, "a": 9001}   # LINK[x] is the door to computer x from the other one
HERE = os.path.dirname(os.path.abspath(__file__))


# ---------- disks
def mount(side):
    for d in (f"/disk/{side}", f"/back/{side}"):
        os.makedirs(d, exist_ok=True)
    cfg = f"/tmp/lazy_{side}.toml"
    open(cfg, "w").write(f'''[faults]
fifo_path="/tmp/faults_{side}"
fifo_path_completed="/tmp/done_{side}"
[cache]
apply_eviction=false
[cache.simple]
custom_size="256mb"
blocks_per_page=1
[filesystem]
log_all_operations=false
logfile=""
''')
    os.mkfifo(f"/tmp/done_{side}")
    fd = os.open(f"/tmp/done_{side}", os.O_RDWR | os.O_NONBLOCK)
    subprocess.Popen(["/opt/lazyfs/lazyfs/build/lazyfs", f"/disk/{side}", "--config-path", cfg,
                      "-o", "allow_other", "-o", "modules=subdir", "-o", f"subdir=/back/{side}", "-f"],
                     stdout=open(f"/tmp/lazyfs_{side}.log", "w"), stderr=subprocess.STDOUT)
    for _ in range(100):
        if os.path.ismount(f"/disk/{side}") and os.path.exists(f"/tmp/faults_{side}"):
            return fd
        time.sleep(0.05)
    sys.exit("LazyFS did not mount: " + open(f"/tmp/lazyfs_{side}.log").read())


def drop_unsynced(side):
    with open(f"/tmp/faults_{side}", "w") as f:
        f.write("lazyfs::clear-cache\n")
    buf, end = b"", time.time() + 10
    while b"finished::clear-cache" not in buf:
        try:
            buf += os.read(DONE[side], 200)
        except BlockingIOError:
            time.sleep(0.002)
        assert time.time() < end, "LazyFS never confirmed the clear"


# ---------- link
class Link:
    """TCP relay. Can be down, can cut after n bytes, swallow replies, or call back on first bytes."""

    def __init__(self, listen, target):
        self.target, self.conns = target, []
        self.up, self.cut_after, self.mute, self.on_bytes = True, None, False, None
        self.s = socket.socket()
        self.s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.s.bind(("127.0.0.1", listen))
        self.s.listen(100)
        threading.Thread(target=self.accept, daemon=True).start()

    def accept(self):
        while True:
            c, _ = self.s.accept()
            if not self.up:
                c.close()
                continue
            try:
                t = socket.create_connection(("127.0.0.1", self.target), timeout=2)
                t.settimeout(None)
            except OSError:
                c.close()
                continue
            self.conns += [c, t]
            threading.Thread(target=self.pump, args=(c, t, True), daemon=True).start()
            threading.Thread(target=self.pump, args=(t, c, False), daemon=True).start()

    def pump(self, src, dst, forward):
        try:
            while True:
                data = src.recv(4096)
                if not data:
                    break
                if not forward and self.mute:
                    continue
                if forward and self.cut_after is not None and len(data) > 20:
                    n, self.cut_after = self.cut_after, None
                    dst.sendall(data[:n])
                    self.up = False
                    self.drop()
                    return
                dst.sendall(data)
                if forward and self.on_bytes and len(data) > 100:
                    cb, self.on_bytes = self.on_bytes, None
                    cb()
        except OSError:
            pass
        for s in (src, dst):
            self.close(s)

    @staticmethod
    def close(s):
        try:
            s.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        s.close()

    def drop(self):
        conns, self.conns = self.conns, []
        for s in conns:
            self.close(s)

    def set(self, up):
        self.up, self.mute, self.cut_after, self.on_bytes = up, False, None, None
        self.drop()


# ---------- computers
def wait_port(port, secs=40):
    end = time.time() + secs
    while time.time() < end:
        try:
            socket.create_connection(("127.0.0.1", port), timeout=1).close()
            return
        except OSError:
            time.sleep(0.02)
    raise RuntimeError(f"nothing listening on {port}")


class Computer:
    def __init__(self, side):
        self.side, self.procs, self.cuts = side, [], 0
        self.other = "b" if side == "a" else "a"

    def spawn(self, cmd, env=None):
        log = open(f"/tmp/{self.side}.log", "a")
        self.procs.append(subprocess.Popen(cmd, stdout=log, stderr=log, start_new_session=True,
                                           env={**os.environ, **(env or {})}))

    def start(self):
        s, d = self.side, f"/disk/{self.side}"
        if KIND == "mqtt":
            os.makedirs(d + "/mq", exist_ok=True)
            strict = OPTION.endswith("strict")
            conf = f"""listener {SVC[s]} 127.0.0.1
allow_anonymous true
user root
persistence_location {d}/mq/
plugin /usr/local/lib/mosquitto_persist_sqlite.so
plugin_opt_sync {'full' if strict else 'normal'}
plugin_opt_flush_period {1 if strict else 5}
""" + ("max_queued_messages 0\n" if strict else "")
            if s == "a":
                conf += f"""connection to-b
address 127.0.0.1:{LINK['b']}
local_clientid bridge-local
remote_clientid bridge-a
cleansession false
restart_timeout 1
keepalive_interval 5
topic orders/# out 1
topic done/# in 1
"""
            open(f"/tmp/mq_{s}.conf", "w").write(conf)
            self.spawn(["mosquitto", "-c", f"/tmp/mq_{s}.conf"])
            wait_port(SVC[s])
            peer = str(SVC[s])
        elif KIND == "couch":
            os.makedirs(d + "/couch", exist_ok=True)
            open(f"/tmp/couch_{s}.ini", "w").write(f"""[couchdb]
database_dir = {d}/couch
view_index_dir = {d}/couch
uuid = {'a' * 32 if s == 'a' else 'b' * 32}
[chttpd]
port = {SVC[s]}
bind_address = 127.0.0.1
[admins]
admin = pw
[cluster]
q = 1
n = 1
""")
            port = 9100 if s == "a" else 9101
            open(f"/tmp/couch_{s}.args", "w").write(
                f"-name couch_{s}@127.0.0.1\n-setcookie x\n-kernel inet_dist_listen_min {port}\n"
                f"-kernel inet_dist_listen_max {port}\n-kernel prevent_overlapping_partitions false\n+Bd -noinput\n")
            self.spawn(["/opt/couchdb/bin/couchdb"], {
                "COUCHDB_ARGS_FILE": f"/tmp/couch_{s}.args",
                "ERL_FLAGS": f"-couch_ini /opt/couchdb/etc/default.ini /tmp/couch_{s}.ini"})
            wait_port(SVC[s])
            peer = f"http://127.0.0.1:{SVC[s]}"
        else:
            peer = f"http://127.0.0.1:{LINK[self.other]}"
        self.spawn(["python3", HERE + "/app.py", KIND, s, str(APP[s]), d + "/app", peer])
        wait_port(APP[s])

    def kill(self):
        for p in self.procs:
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            p.wait()
        self.procs = []

    def power_cut(self, restart=True):
        self.kill()
        if not KILL_ONLY:
            drop_unsynced(self.side)
        self.cuts += 1
        if restart:
            self.start()


def http(side, path, post=False, timeout=5):
    req = urllib.request.Request(f"http://127.0.0.1:{APP[side]}{path}", data=b"" if post else None)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def state(side):
    try:
        return http(side, "/")
    except Exception:
        return {}


saved = []   # orders the "user" on A was told are saved
counter = 0


def send(mid=None, tries=200):
    global counter
    if mid is None:
        counter += 1
        mid = f"o-{counter}"
    for _ in range(tries):
        try:
            http("a", "/send?id=" + mid, post=True)
            if mid not in saved:
                saved.append(mid)
            return mid
        except Exception:
            time.sleep(0.05)
    return mid


def wait_for(cond, secs):
    end = time.time() + secs
    while time.time() < end:
        if cond():
            return True
        time.sleep(0.02)
    return False


def done_of(mid):
    return "d-" + mid[2:]


def round_trip(mid, secs=None):
    return wait_for(lambda: done_of(mid) in state("a"), secs or (20 if KIND == "couch" else 8))


def heal():
    for l in links.values():
        l.set(True)
    for s in "ab":
        for f in (f"/tmp/crash_{s}", f"/tmp/hit_{s}"):
            if os.path.exists(f):
                os.unlink(f)


def settle(quiet=15, limit=900):
    """Link up, both computers on: wait until nothing has changed for a while."""
    heal()
    start = last_change = time.time()
    prev = None
    while time.time() - start < limit:
        a, b = state("a"), state("b")
        cur = (len(a), len(b))
        if cur != prev:
            prev, last_change = cur, time.time()
        if all(m in b and done_of(m) in a for m in saved):
            break
        if time.time() - last_change > (max(quiet, 120) if KIND == "couch" else quiet):
            break
        time.sleep(0.5)
    time.sleep(2)
    return round(time.time() - start)


def tally(ids):
    a, b = state("a"), state("b")
    return {
        "saved": len(ids),
        "orders_lost": sum(m not in b for m in ids),
        "news_lost": sum(m in b and done_of(m) not in a for m in ids),
        "orders_taken_twice": sum(b.get(m, [0, 0])[1] > 1 for m in ids),
        "news_taken_twice": sum(a.get(done_of(m), [0, 0])[1] > 1 for m in ids),
        "handed_to_app_again": sum(max(0, b.get(m, [1])[0] - 1) for m in ids)
                               + sum(max(0, a.get(done_of(m), [1])[0] - 1) for m in ids),
    }


def report(name, ids, extra=None):
    line = {"option": OPTION, "test": name, **tally(ids), **(extra or {})}
    print(json.dumps(line), flush=True)


# ---------- forced failures, one named moment at a time
def p1_saved_not_sent():
    links["b"].set(False)
    m = send()
    A.power_cut()
    heal()
    round_trip(m)


def p2_link_cut_mid_send():
    time.sleep(0.05)
    links["b"].cut_after = random.randint(1, 120)
    m = send()
    wait_for(lambda: not links["b"].up, 8)
    if random.random() < 0.5:
        A.power_cut()
    heal()
    round_trip(m)


def p3_receiver_cut_on_arrival():
    hit = threading.Event()
    links["b"].on_bytes = hit.set
    m = send()
    hit.wait(8)
    time.sleep(random.choice([0, 0, 0.002, 0.01, 0.05]))
    B.power_cut()
    heal()
    round_trip(m)


def p4_receiver_cut_after_save():
    links["b"].mute = True                       # nothing gets back to the sender
    m = send()
    wait_for(lambda: m in state("b"), 8)
    B.power_cut()
    heal()
    round_trip(m)


def p5_ack_lost():
    links["b"].mute = True
    m = send()
    wait_for(lambda: m in state("b"), 8)
    links["b"].set(False)
    time.sleep(0.3)
    heal()
    round_trip(m)


def p6_sent_again_later():
    m = send()
    round_trip(m)
    time.sleep(0.2)
    B.power_cut()
    send(m)                                      # the same order, sent a second time
    if KIND in ("own", "naive"):                 # and the same request replayed at the receiver
        http("b", "/deliver?id=" + m, post=True)
    time.sleep(1.5 if KIND != "couch" else 4)


def hooked(point, where):
    """own/naive only: cut the power at an exact line of the program."""
    def run():
        side = A if where == "a" else B
        open(f"/tmp/crash_{where}", "w").write(point)
        m = send()
        assert wait_for(lambda: os.path.exists(f"/tmp/hit_{where}"), 8), "hook never reached: " + point
        side.power_cut()
        heal()
        round_trip(m)
    run.__name__ = "exact_" + point
    return run


def points():
    tests = [p1_saved_not_sent, p2_link_cut_mid_send, p3_receiver_cut_on_arrival,
             p4_receiver_cut_after_save, p5_ack_lost, p6_sent_again_later]
    if KIND in ("own", "naive"):
        tests += [hooked("after_sender_save", "a"), hooked("before_receiver_save", "b"),
                  hooked("after_receiver_save", "b"), hooked("after_reply_before_mark", "a")]
    for t in tests:
        first = len(saved)
        for _ in range(TRIALS):
            heal()
            t()
        took = settle()
        report(t.__name__, saved[first:], {"trials": TRIALS, "settle_s": took})


def backlog():
    """A long outage: many orders pile up with the link down."""
    links["b"].set(False)
    first = len(saved)
    for _ in range(BACKLOG):
        send(tries=3)
    if KIND == "mqtt":
        time.sleep(60)                           # let the broker write its queue out
    A.power_cut()
    took = settle(quiet=20)
    report("backlog", saved[first:], {"drain_s": took})


def chaos():
    """Orders keep coming while power cuts and link drops land at random."""
    first, stop = len(saved), threading.Event()

    def user():
        while not stop.is_set():
            send(tries=1)
            time.sleep(random.uniform(0.02, 0.3))

    heal()
    t = threading.Thread(target=user, daemon=True)
    t.start()
    before = A.cuts + B.cuts
    while A.cuts + B.cuts - before < CUTS:
        time.sleep(random.uniform(0.05, 1.5 if KIND != "couch" else 4))
        r = random.random()
        if r < 0.55:
            random.choice([A, B]).power_cut()
        elif r < 0.7:
            links["b"].set(False)
            links["a"].set(False)
        else:
            heal()
    stop.set()
    t.join()
    took = settle(quiet=20)
    report("chaos", saved[first:], {"power_cuts": CUTS, "settle_s": took})


def control():
    """Prove the power cut really loses unflushed writes, and keeps flushed ones."""
    for name, sync in (("flushed", True), ("unflushed", False)):
        with open(f"/disk/a/{name}", "w") as f:
            f.write("here")
            f.flush()
            if sync:
                os.fsync(f.fileno())
    drop_unsynced("a")
    result = {n: open(f"/disk/a/{n}").read() for n in ("flushed", "unflushed")}
    assert result == {"flushed": "here", "unflushed": ""}, result
    print(json.dumps({"control": "power cut keeps fsynced data, drops the rest", **result}), flush=True)


if __name__ == "__main__":
    if KIND == "couch":
        subprocess.run(["/opt/couchdb/erts-" + next(d[5:] for d in os.listdir("/opt/couchdb") if d.startswith("erts-"))
                        + "/bin/epmd", "-daemon"], check=True)
    DONE = {s: mount(s) for s in "ab"}
    control()
    links = {"b": Link(LINK["b"], SVC["b"] if KIND == "mqtt" else SVC["b"] if KIND == "couch" else APP["b"]),
             "a": Link(LINK["a"], SVC["a"] if KIND in ("mqtt", "couch") else APP["a"])}
    A, B = Computer("a"), Computer("b")
    B.start()
    A.start()
    if KIND == "couch":
        sys.path.insert(0, HERE)
        import base64

        def couch(side, method, path, body=None):
            r = urllib.request.Request(f"http://127.0.0.1:{SVC[side]}{path}", method=method,
                                       data=None if body is None else json.dumps(body).encode(),
                                       headers={"Content-Type": "application/json", "Authorization":
                                                "Basic " + base64.b64encode(b"admin:pw").decode()})
            return json.loads(urllib.request.urlopen(r, timeout=10).read())

        for s in "ab":
            for db in ("_users", "_replicator", "m"):
                couch(s, "PUT", "/" + db)
        for s, o in (("a", "b"), ("b", "a")):
            couch(s, "PUT", "/_replicator/push", {
                "source": f"http://admin:pw@127.0.0.1:{SVC[s]}/m",
                "target": f"http://admin:pw@127.0.0.1:{LINK[o]}/m", "continuous": True})
    # one clean round trip first, so sessions and subscriptions exist and are on disk
    for _ in range(100):
        m = send()
        if round_trip(m, 10):
            break
    else:
        sys.exit("never managed a first round trip")
    time.sleep(8)
    saved.clear()
    try:
        if MODE in ("points", "all"):
            points()
        if MODE in ("backlog", "all"):
            backlog()
        if MODE in ("chaos", "all"):
            chaos()
    finally:
        A.kill()
        B.kill()
