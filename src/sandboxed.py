"""Prints the processes that live in Peer's sandbox: argument 1 is a folder they may write, argument 2 a file they may not.

The kernel answers, not the process: its name, folder, parent and environment are its own to change, its sandbox is not.
Both paths must exist, or every answer is "denied".
"""
import ctypes
import subprocess
import sys

check = ctypes.CDLL("/usr/lib/libsandbox.1.dylib").sandbox_check
check.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
check.restype = ctypes.c_int
PATH_WITHOUT_REPORT = 1 | 0x40000000


def denied(pid, path):
    return check(pid, b"file-write-data", PATH_WITHOUT_REPORT, ctypes.c_char_p(path.encode())) != 0


inside, outside = sys.argv[1:3]
listing = subprocess.run(["/bin/ps", "-axo", "pid="], capture_output=True, text=True, check=True).stdout
for pid in map(int, listing.split()):
    if check(pid, None, 0) == 1 and not denied(pid, inside) and denied(pid, outside):
        print(pid)
