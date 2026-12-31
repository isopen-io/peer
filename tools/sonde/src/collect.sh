#!/bin/sh
# A COPY OF WHAT A SMALL DEVICE SAYS OF ITSELF, for "sonde --root": for a router, a board, a camera, whatever runs a Linux
# too small for Sonde. It only needs a shell and the usual small programs (busybox has them all). It reads, installs
# nothing, and writes the copy in a temporary folder that it takes away.
#
#   sonde collect | ssh root@board sh > board.tar
#   mkdir board && tar -xf board.tar -C board && sonde scan --root board
#
# Never copied: the words a program was started with, passwords, serial numbers, addresses of the hardware.
set -u
umask 077
T=$(mktemp -d "${TMPDIR:-/tmp}/sonde.XXXXXX") || exit 1
trap 'rm -rf "$T"' EXIT
trap 'exit 1' HUP INT TERM

keep() { [ -r "$1" ] && mkdir -p "$T${1%/*}" && cat "$1" > "$T$1" 2>/dev/null; return 0; }
link() { to=$(readlink "$1" 2>/dev/null) && [ -n "$to" ] && mkdir -p "$T${1%/*}" && ln -s "$to" "$T$1" 2>/dev/null; return 0; }

# --- the devices: folders, links, and the files that are named here ---
for top in /sys/devices /sys/bus /sys/class /sys/block /sys/dev /sys/module /sys/power /sys/firmware/acpi; do
  [ -d "$top" ] || continue
  find "$top" -type d 2>/dev/null | while IFS= read -r d; do mkdir -p "$T$d"; done
  find "$top" -type l 2>/dev/null | while IFS= read -r l; do link "$l"; done
done
[ -d /sys/firmware/efi ] && mkdir -p "$T/sys/firmware/efi"
find /sys/devices /sys/module /sys/power /sys/firmware/acpi -type f 2>/dev/null | while IFS= read -r f; do
  case "${f##*/}" in
    uevent) mkdir -p "$T${f%/*}"; grep -E '^(MAJOR|MINOR|DEVNAME|DEVTYPE|DRIVER|INTERFACE)=' "$f" > "$T$f" 2>/dev/null;;
    vendor|device|class|modalias|idVendor|idProduct|product|manufacturer|interface|bInterfaceClass|bDeviceClass|bMaxPower|boot_vga|current_link_*|max_link_*|runtime_status) keep "$f";;
    dev|size|ro|removable|partition|stat|rotational|scheduler|read_ahead_kb|model|name|label|type|status|online|state|family|soc_id|machine|revision) keep "$f";;
    operstate|speed|mtu|rx_bytes|tx_bytes|rx_errors|tx_errors|soft|hard|temp|temp*_input|temp*_crit|temp*_label|fan*_input|fan*_max|fan*_label|trip_point_*|pwm*|npwm|ngpio|base) keep "$f";;
    scaling_*|cpuinfo_*|energy_*|no_turbo|capacity|cycle_count|charge_*|voltage_now|power_now|current_now|model_name|scope|brightness|max_brightness|identity|timeout|erasesize|sys_vendor|product_name|product_version|bios_*|mem_sleep|platform_profile*) keep "$f";;
  esac
done

# --- the board, the memory, the processes ---
for f in /proc/device-tree/model /proc/device-tree/compatible /proc/cpuinfo /proc/meminfo /proc/modules /proc/mtd /proc/uptime /proc/loadavg /proc/version /proc/vmstat /proc/swaps /proc/pressure/memory /proc/self/mountinfo /proc/net/dev /proc/net/route /proc/net/if_inet6 /proc/net/tcp /proc/net/tcp6 /proc/net/udp /proc/net/udp6; do keep "$f"; done
find /proc/sys/kernel /proc/sys/vm /proc/sys/fs /proc/sys/net/core /proc/sys/net/ipv4 -type f 2>/dev/null | while IFS= read -r f; do case "$f" in *secret*|*_key|*/random/uuid) ;; *) keep "$f";; esac; done
for p in /proc/[0-9]*; do
  for f in stat status cgroup; do keep "$p/$f"; done
  for l in exe cwd; do link "$p/$l"; done
  [ -r "$p/fd" ] && mkdir -p "$T$p/fd" && for l in "$p"/fd/*; do link "$l"; done
done

# --- the system ---
for f in /etc/os-release /usr/lib/os-release /etc/openwrt_release /etc/timezone /etc/resolv.conf; do keep "$f"; done
link /etc/localtime
mkdir -p "$T/etc"; cut -d: -f1-4 /etc/passwd 2>/dev/null | sed 's/^\([^:]*\):[^:]*:/\1:x:/' > "$T/etc/passwd"
for d in /etc/init.d /etc/rc.d /etc/rc*.d; do [ -d "$d" ] && mkdir -p "$T$d" && for f in "$d"/*; do [ -e "$f" ] && : > "$T$f"; done; done
tar -cf - -C "$T" .
