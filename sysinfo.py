"""CPU, memory and disk figures for the server control panel (manager.py), with the standard library only.

    proc_times(pid) -> (cpu seconds used so far, resident memory in bytes)   for one process
    sys_times()     -> (busy seconds, total seconds) since start-up          for the whole computer
    sys_memory()    -> (total bytes, available bytes)
CPU percentages come from two readings a few seconds apart (see Sampler). Each figure is None where the system
won't say. Linux reads /proc; macOS asks ps, sysctl and vm_stat; Windows calls the kernel through ctypes.
"""
import os
import re
import subprocess
import sys
import time

WINDOWS = os.name == "nt"
MAC = sys.platform == "darwin"


def _run(*cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


if WINDOWS:
    import ctypes
    from ctypes import wintypes

    class _FT(ctypes.Structure):
        _fields_ = [("lo", wintypes.DWORD), ("hi", wintypes.DWORD)]

    def _secs(ft):
        return ((ft.hi << 32) | ft.lo) / 1e7

    class _PMC(ctypes.Structure):
        _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD), ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t), ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t), ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t), ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]

    class _MEM(ctypes.Structure):
        _fields_ = [("dwLength", wintypes.DWORD), ("dwMemoryLoad", wintypes.DWORD), ("ullTotalPhys", ctypes.c_uint64),
                    ("ullAvailPhys", ctypes.c_uint64), ("ullTotalPageFile", ctypes.c_uint64), ("ullAvailPageFile", ctypes.c_uint64),
                    ("ullTotalVirtual", ctypes.c_uint64), ("ullAvailVirtual", ctypes.c_uint64), ("ullAvailExtendedVirtual", ctypes.c_uint64)]

    def proc_times(pid):
        k32 = ctypes.windll.kernel32
        h = k32.OpenProcess(0x1000 | 0x0010, False, pid)          # PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ
        if not h:
            return None, None
        try:
            c, e, kern, user = _FT(), _FT(), _FT(), _FT()
            cpu = _secs(kern) + _secs(user) if k32.GetProcessTimes(h, ctypes.byref(c), ctypes.byref(e), ctypes.byref(kern), ctypes.byref(user)) else None
            pmc = _PMC()
            pmc.cb = ctypes.sizeof(pmc)
            rss = pmc.WorkingSetSize if k32.K32GetProcessMemoryInfo(h, ctypes.byref(pmc), pmc.cb) else None
            return cpu, rss
        finally:
            k32.CloseHandle(h)

    def sys_times():
        idle, kern, user = _FT(), _FT(), _FT()
        if not ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kern), ctypes.byref(user)):
            return None, None
        total = _secs(kern) + _secs(user)                          # kernel time includes idle time
        return total - _secs(idle), total

    def sys_memory():
        m = _MEM()
        m.dwLength = ctypes.sizeof(m)
        if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):
            return None, None
        return m.ullTotalPhys, m.ullAvailPhys

elif MAC:
    def proc_times(pid):
        out = _run("ps", "-o", "rss=,time=", "-p", str(pid)).split()
        if len(out) < 2:
            return None, None
        parts = [float(x) for x in re.split(r"[:-]", out[1])][::-1]       # [[days-]hours:]minutes:seconds
        secs = sum(v * m for v, m in zip(parts, (1, 60, 3600, 86400)))
        return secs, int(out[0]) * 1024

    _ncpu = os.cpu_count() or 1
    _clock = [None]

    def sys_times():
        # macOS has no simple running total, so add up every process's share (ps %cpu) and turn it into a total
        # that grows like the others: busy = share x elapsed time.
        share = sum(float(x) for x in _run("ps", "-A", "-o", "%cpu=").split() if re.match(r"^[\d.]+$", x)) / 100 / _ncpu
        now = time.monotonic()
        if _clock[0] is None:
            _clock[0] = [now, 0.0]
        start, busy = _clock[0]
        busy += min(1.0, share) * (now - start)
        _clock[0] = [now, busy]
        return busy, now

    def sys_memory():
        total = int((_run("sysctl", "-n", "hw.memsize").strip() or "0"))
        vm = _run("vm_stat")
        page = int((re.search(r"page size of (\d+)", vm) or [0, 4096])[1])
        pages = lambda name: int((re.search(r"%s:\s+(\d+)" % name, vm) or [0, 0])[1])
        avail = (pages("Pages free") + pages("Pages inactive") + pages("Pages speculative") + pages("Pages purgeable")) * page
        return (total or None), (avail if vm else None)

else:                                                              # Linux (and Docker)
    _tick = os.sysconf("SC_CLK_TCK") if hasattr(os, "sysconf") else 100
    _page = os.sysconf("SC_PAGE_SIZE") if hasattr(os, "sysconf") else 4096

    def proc_times(pid):
        try:
            with open("/proc/%d/stat" % pid) as f:
                fields = f.read().rsplit(")", 1)[1].split()
            with open("/proc/%d/statm" % pid) as f:
                rss = int(f.read().split()[1]) * _page
            return (int(fields[11]) + int(fields[12])) / _tick, rss
        except (OSError, IndexError, ValueError):
            return None, None

    def sys_times():
        try:
            with open("/proc/stat") as f:
                v = [int(x) for x in f.readline().split()[1:]]
            idle = v[3] + (v[4] if len(v) > 4 else 0)
            return (sum(v) - idle) / _tick, sum(v) / _tick
        except (OSError, ValueError, IndexError):
            return None, None

    def sys_memory():
        try:
            with open("/proc/meminfo") as f:
                m = {k: int(v.split()[0]) * 1024 for k, v in (line.split(":", 1) for line in f if ":" in line)}
            return m.get("MemTotal"), m.get("MemAvailable", m.get("MemFree"))
        except (OSError, ValueError):
            return None, None


class Sampler:
    """Readings every few seconds; keeps the last `keep` for the panel's small charts."""

    def __init__(self, keep=72):
        self.keep, self.history, self._last = keep, [], None

    def sample(self, pid):
        now = time.monotonic()
        pcpu, prss = proc_times(pid) if pid else (None, None)
        busy, total = sys_times()
        mem_total, mem_avail = sys_memory()
        point = {"t": time.time(), "proc_rss": prss, "mem_total": mem_total, "mem_avail": mem_avail, "proc_cpu": None, "sys_cpu": None}
        last = self._last
        if last:
            dt = now - last["now"]
            if pcpu is not None and last["pcpu"] is not None and dt > 0 and pid == last["pid"]:
                point["proc_cpu"] = round(max(0.0, (pcpu - last["pcpu"]) / dt / (os.cpu_count() or 1) * 100), 1)
            if busy is not None and last["busy"] is not None and total - last["total"] > 0:
                point["sys_cpu"] = round(max(0.0, min(100.0, (busy - last["busy"]) / (total - last["total"]) * 100)), 1)
        self._last = {"now": now, "pid": pid, "pcpu": pcpu, "busy": busy, "total": total}
        self.history = (self.history + [point])[-self.keep:]
        return point
