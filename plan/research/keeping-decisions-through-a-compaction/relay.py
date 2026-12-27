# Runs a command on a pseudo-terminal and passes bytes both ways. Usage: python3 -I relay.py cols rows cmd...
import fcntl, os, pty, select, struct, sys, termios

cols, rows, command = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3:]
pid, fd = pty.fork()
if pid == 0:
    fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))
    os.execv(command[0], command)
try:
    while True:
        ready, _, _ = select.select([0, fd], [], [])
        if 0 in ready:
            data = os.read(0, 4096)
            if not data:
                break
            os.write(fd, data)
        if fd in ready:
            data = os.read(fd, 65536)
            if not data:
                break
            os.write(1, data)
except OSError:
    pass
finally:
    try:
        os.kill(pid, 9)  # only the program started above
    except ProcessLookupError:
        pass
