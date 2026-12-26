"""The last step into Peer's Linux sandbox: closes what mounts cannot, then becomes the command.

    confine.py --abi                       closes it, and says what this kernel's Landlock can do (0: nothing)
    confine.py [--closed 8130,8131] -- cmd…

The network is shared with the machine, because the model answers there. Two doors come with it: sockets without a file
(X11 listens on one: whoever reaches it types in your windows), and the ports of an acceptance test, where the test
account's password goes. Landlock closes both. A filter of system calls closes the other kinds of sockets (vsock leads
from a virtual machine, WSL among them, to its host), the protocols that reach a TCP port without being TCP for Landlock
(MPTCP, SMC), a connection opened by the first bytes it sends, io_uring, which opens sockets behind the filter's back, and the
keys the kernel keeps for a person. All of it holds for this process and for all it starts, and cannot be undone.
"""
import ctypes
import os
import struct
import sys

CREATE, ADD, RESTRICT = 444, 445, 446  # the same numbers on every architecture
BIND_TCP, CONNECT_TCP = 1, 2
SCOPE_ABSTRACT_UNIX_SOCKET = 1
RULE_NET_PORT = 2
NET_ABI, SCOPE_ABI = 4, 6
libc = ctypes.CDLL(None, use_errno=True)


def ask(function, *args):
    return function(*(ctypes.c_long(a) if isinstance(a, int) else a for a in args))


def sure(what, function, *args):
    result = ask(function, *args)
    if result < 0:
        raise OSError(ctypes.get_errno(), what)
    return result


def abi():
    return max(0, ask(libc.syscall, CREATE, None, 0, 1))


# Machine: its number for seccomp, then socket, then add_key, request_key and keyctl, then what sends to an address, with
# the place of its flags.
CALLS = {
    "x86_64": (0xC000003E, 41, (248, 249, 250), ((44, 3), (46, 2), (307, 3))),
    "aarch64": (0xC00000B7, 198, (217, 218, 219), ((206, 3), (211, 2), (269, 3))),
}
IO_URING_SETUP = 425
UNIX, INET, INET6, NETLINK = 1, 2, 10, 16
LOAD, EQUAL, AT_LEAST, HAS, RETURN = 0x20, 0x15, 0x35, 0x45, 0x06
MSG_FASTOPEN = 0x20000000
BEYOND_IP = 256  # protocols from here on are Linux's own: MPTCP, SMC
ALLOW, REFUSE = 0x7FFF0000, 0x00050000


def filter_calls():
    machine = os.uname().machine
    if machine not in CALLS:
        raise OSError(0, f"no filter of system calls for {machine}")
    number, socket, keys, sends = CALLS[machine]
    program = [
        (LOAD, 0, 0, 4), (EQUAL, 1, 0, number), (RETURN, 0, 0, REFUSE | 38),
        (LOAD, 0, 0, 0), (AT_LEAST, 0, 1, 0x40000000), (RETURN, 0, 0, REFUSE | 38),
        (EQUAL, 0, 1, IO_URING_SETUP), (RETURN, 0, 0, REFUSE | 38),
    ]
    for key in keys:
        program += [(EQUAL, 0, 1, key), (RETURN, 0, 0, REFUSE | 1)]
    # Such a call connects, and Linux only began to ask Landlock about it lately. Programs then connect the usual way.
    for call, flags in sends:
        program += [(EQUAL, 0, 4, call), (LOAD, 0, 0, 16 + 8 * flags), (HAS, 0, 1, MSG_FASTOPEN), (RETURN, 0, 0, REFUSE | 95), (RETURN, 0, 0, ALLOW)]
    program += [(EQUAL, 1, 0, socket), (RETURN, 0, 0, ALLOW), (LOAD, 0, 0, 16)]
    for family in (INET, INET6):
        program += [(EQUAL, 0, 4, family), (LOAD, 0, 0, 32), (AT_LEAST, 0, 1, BEYOND_IP), (RETURN, 0, 0, REFUSE | 93), (RETURN, 0, 0, ALLOW)]
    for family in (UNIX, NETLINK):
        program += [(EQUAL, 0, 1, family), (RETURN, 0, 0, ALLOW)]
    program += [(RETURN, 0, 0, REFUSE | 97)]
    code = ctypes.create_string_buffer(b"".join(struct.pack("=HBBI", *line) for line in program))
    sure("seccomp", libc.prctl, 22, 2, struct.pack("@HxxxxxxP", len(program), ctypes.addressof(code)), 0, 0)


def confine(closed):
    have = abi()
    if closed and have < NET_ABI:
        raise OSError(0, "this kernel cannot close a port")
    sure("no new privileges", libc.prctl, 38, 1, 0, 0, 0)
    net = BIND_TCP | CONNECT_TCP if closed else 0
    scope = SCOPE_ABSTRACT_UNIX_SOCKET if have >= SCOPE_ABI else 0
    if net or scope:
        landlock(closed, net, scope, have)
    filter_calls()


def landlock(closed, net, scope, have):
    attributes = struct.pack("=QQQ", 0, net, scope) if have >= SCOPE_ABI else struct.pack("=QQ", 0, net)
    rules = sure("landlock", libc.syscall, CREATE, attributes, len(attributes), 0)
    # Landlock only allows: every port but these.
    for port in range(65536) if net else ():
        if port not in closed:
            sure("landlock", libc.syscall, ADD, rules, RULE_NET_PORT, struct.pack("=QQ", net, port), 0)
    sure("landlock", libc.syscall, RESTRICT, rules, 0)
    os.close(rules)


def main(args):
    closed = {int(p) for p in args[1].split(",")} if args[0] == "--closed" else set()
    try:
        confine(closed)
    except OSError as e:
        sys.exit(f"the sandbox could not be closed: {e}")
    if args == ["--abi"]:
        print(abi())
        return
    command = args[args.index("--") + 1:]
    try:
        os.execvp(command[0], command)
    except OSError as e:
        sys.exit(f"{command[0]}: {e.strerror}")


main(sys.argv[1:])
