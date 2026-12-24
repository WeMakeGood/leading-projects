"""The program on each computer: one per side, killed and restarted with its computer.

kind: own    our outbox and inbox in SQLite, sent over HTTP
      naive  the same, but saves without fsync and takes whatever arrives as new
      mqtt   hands the message to a local Mosquitto, which bridges to the other one
      couch  writes a document to a local CouchDB, which replicates it
A sends orders (o-N). B "carries out" each one it takes and sends news back (d-N).
"""
import base64, json, os, queue, sqlite3, sys, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

kind, side, port, data, peer = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
NAIVE = kind == "naive"
lock = threading.RLock()


def open_db():
    os.makedirs(data, exist_ok=True)
    db = sqlite3.connect(data + "/app.db", check_same_thread=False, isolation_level=None)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=" + ("OFF" if NAIVE else "FULL"))
    db.executescript("""
      CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY, arrived INT NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, handed INT NOT NULL, acted INT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);""")
    return db


db = open_db()


def hook(point):
    """Freeze here if the test asked for a power cut at exactly this point."""
    f = "/tmp/crash_" + side
    try:
        if open(f).read() != point:
            return
    except FileNotFoundError:
        return
    os.unlink(f)
    open("/tmp/hit_" + side, "w").close()
    time.sleep(3600)


def reply_for(mid):
    return "d-" + mid[2:] if side == "b" and mid.startswith("o-") else None


def receive(mid):
    """Record the arrival and, if it is new, act on it: one transaction."""
    hook("before_receiver_save")
    with lock:
        db.execute("BEGIN IMMEDIATE")
        new = db.execute("SELECT 1 FROM inbox WHERE id=?", (mid,)).fetchone() is None
        if new:
            db.execute("INSERT INTO inbox VALUES(?,1,1)", (mid,))
        else:
            db.execute("UPDATE inbox SET handed=handed+1, acted=acted+? WHERE id=?", (int(NAIVE), mid))
        if kind in ("own", "naive") and reply_for(mid):
            db.execute("INSERT OR IGNORE INTO outbox(id) VALUES(?)", (reply_for(mid),))
        db.execute("COMMIT")
    hook("after_receiver_save")


# ---- own / naive: courier that retries until the other side says it has saved
def courier():
    while True:
        with lock:
            rows = [r[0] for r in db.execute("SELECT id FROM outbox WHERE arrived=0 ORDER BY rowid LIMIT 50")]
        for mid in rows:
            hook("after_sender_save")
            try:
                urllib.request.urlopen(f"{peer}/deliver?id={mid}", data=b"x" * 200, timeout=2).read()
            except Exception:
                break
            hook("after_reply_before_mark")
            with lock:
                db.execute("UPDATE outbox SET arrived=1 WHERE id=?", (mid,))
        else:
            if rows:
                continue
        time.sleep(0.05)


# ---- mqtt
def start_mqtt():
    import paho.mqtt.client as mqtt
    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="app-" + side,
                    clean_session=False, manual_ack=True)
    work = queue.Queue()
    c.on_connect = lambda c, *a: c.subscribe("orders/#" if side == "b" else "done/#", qos=1)
    c.on_message = lambda c, u, m: work.put(m)
    c.reconnect_delay_set(1, 1)
    c.max_queued_messages_set(0)
    c.connect_async("127.0.0.1", int(peer), keepalive=10)
    c.loop_start()

    def publish(topic, mid):
        if not c.is_connected():
            return False
        info = c.publish(f"{topic}/{mid}", mid + " " * 200, qos=1)
        try:
            info.wait_for_publish(3)
            return info.is_published()
        except Exception:
            return False

    def worker():
        while True:
            m = work.get()
            mid = m.topic.split("/")[1]
            receive(mid)
            if reply_for(mid) and not publish("done", reply_for(mid)):
                c.reconnect()          # not acknowledged, so the broker hands it over again
                continue
            c.ack(m.mid, m.qos)        # acknowledge only after saving

    threading.Thread(target=worker, daemon=True).start()
    return lambda mid: publish("orders", mid)


# ---- couch
def couch(method, path, body=None, timeout=10):
    req = urllib.request.Request(peer + path, method=method,
                                 data=None if body is None else json.dumps(body).encode())
    req.add_header("Authorization", "Basic " + base64.b64encode(b"admin:pw").decode())
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, {}


def couch_put(mid):
    try:
        return couch("PUT", "/m/" + mid, {"pad": " " * 200})[0] in (201, 409)
    except Exception:
        return False


def follow():
    while True:
        try:
            with lock:
                row = db.execute("SELECT v FROM kv WHERE k='since'").fetchone()
            since = row[0] if row else "0"
            st, res = couch("GET", f"/m/_changes?feed=longpoll&timeout=2000&since={since}&limit=50")
            if st != 200:
                raise OSError(st)
            for ch in res["results"]:
                mid = ch["id"]
                if mid.startswith("o-" if side == "b" else "d-"):
                    receive(mid)
                    if reply_for(mid) and not couch_put(reply_for(mid)):
                        raise OSError("reply not saved")
            with lock:
                db.execute("INSERT OR REPLACE INTO kv VALUES('since',?)", (str(res["last_seq"]),))
        except Exception:
            time.sleep(0.3)


if kind in ("own", "naive"):
    threading.Thread(target=courier, daemon=True).start()

    def send(mid):
        with lock:
            db.execute("INSERT OR IGNORE INTO outbox(id) VALUES(?)", (mid,))
        return True
elif kind == "mqtt":
    send = start_mqtt()
else:
    send = couch_put
    threading.Thread(target=follow, daemon=True).start()


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def answer(self, code, obj=None):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        path, mid = self.path.split("?id=")
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if path == "/send":
            self.answer(200 if send(mid) else 503)
        else:
            receive(mid)
            self.answer(200)           # sent only once the save is committed

    def do_GET(self):
        with lock:
            rows = db.execute("SELECT id, handed, acted FROM inbox").fetchall()
        self.answer(200, {r[0]: [r[1], r[2]] for r in rows})


ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
