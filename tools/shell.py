#!/usr/bin/env python3
# A TERMINAL FOR ONE SHELL: node has none of its own. It starts what it is told in a new terminal, as the user who runs it,
# and carries the bytes. It ends with whoever started it: a closed input hangs the shell up, as a closed window would.
#
#   python3 -I shell.py <columns> <rows> <program> <word>…
#
# In:  one letter, a length on 4 bytes, then as many bytes. D: what is typed. S: "<columns> <rows>", the window changed.
# Out: what the terminal shows, as it is. The shell's own code ends this program.
import fcntl
import os
import pty
import select
import signal
import struct
import sys
import termios


def sized(fd, text):
    columns, rows = (max(1, min(1000, int(n))) for n in text.split())
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, columns, 0, 0))


def whole(fd, data):
    while data:
        data = data[os.write(fd, data):]


def main():
    columns, rows, *words = sys.argv[1:]
    ready, go = os.pipe()
    pid, terminal = pty.fork()
    if pid == 0:
        # The size first: a program that draws the whole screen reads it once.
        os.close(go)
        os.read(ready, 1)
        os.close(ready)
        for s in (signal.SIGPIPE, signal.SIGINT, signal.SIGQUIT, signal.SIGHUP, signal.SIGTERM):
            signal.signal(s, signal.SIG_DFL)
        try:
            os.execvp(words[0], words)
        except OSError as e:
            os.write(2, f"{words[0]}: {e.strerror}\r\n".encode())
            os._exit(127)
    os.close(ready)
    sized(terminal, f"{columns} {rows}")
    os.write(go, b".")
    os.close(go)

    held = b""       # frames that came in part
    typed = b""      # what the shell has not taken yet: a long paste must not stop its output
    listening = True
    os.set_blocking(terminal, False)
    while True:
        reads = [terminal] + ([0] if listening and len(typed) < 1_000_000 else [])
        can_read, can_write, _ = select.select(reads, [terminal] if typed else [], [])
        if terminal in can_read:
            try:
                data = os.read(terminal, 65536)
            except BlockingIOError:
                data = None
            except OSError:  # Linux says so when the last program has closed it
                data = b""
            if data == b"":
                break
            if data:
                whole(1, data)
        if can_write:
            try:
                typed = typed[os.write(terminal, typed[:4096]):]
            except BlockingIOError:
                pass
            except OSError:
                break
        if 0 in can_read:
            data = os.read(0, 65536)
            if not data:
                listening = False
                break
            held += data
            while len(held) >= 5:
                size = struct.unpack(">I", held[1:5])[0]
                if len(held) < 5 + size:
                    break
                kind, body, held = held[:1], held[5:5 + size], held[5 + size:]
                if kind == b"D":
                    typed += body
                elif kind == b"S":
                    sized(terminal, body.decode())
    if not listening:
        # The window was closed: everything in it is told, and what does not listen is ended.
        try:
            os.killpg(pid, signal.SIGHUP)
        except OSError:
            pass
    os.close(terminal)
    signal.signal(signal.SIGALRM, lambda *_: os.kill(pid, signal.SIGKILL))
    signal.alarm(2)
    _, status = os.waitpid(pid, 0)
    sys.exit(os.waitstatus_to_exitcode(status) if os.WIFEXITED(status) else 128 + os.WTERMSIG(status))


main()
