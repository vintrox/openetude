"""OpenEtude Home away from home: cloudflared, Cloudflare's free program that gives this computer an address on the internet.

Nothing here happens unless somebody asks for it: in the Windows installer, in the Mac app, in the control panel under "Phones and tablets", or with
    python3 away.py            get cloudflared for this computer, unless it is there already
    python3 away.py --ask      the same, but ask first (the "anywhere" launchers do)

A cloudflared that is on the computer already (from Homebrew, winget or a Linux package) is used as it is. Otherwise it is fetched from
Cloudflare's own release page at GitHub, in the version named below, and used only if it is byte for byte the file whose SHA-256 is written
here. It is kept with the profiles, in the folder "cloudflared"; removing that folder removes it. It isn't put into backups, and it never
starts by itself. Standard library only.

A new version: take the name, size and SHA-256 of each file from https://github.com/cloudflare/cloudflared/releases. Cloudflare supports
each version for a year.
"""
import glob
import hashlib
import os
import platform
import secrets
import shutil
import ssl
import stat
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request

VERSION = "2026.12.2"
PAGE = "https://github.com/cloudflare/cloudflared/releases/download/%s/%s"
FILES = {                          # this kind of computer: the file, its size, its SHA-256
    "windows-amd64": ("cloudflared-windows-amd64.exe", 56006800, "6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264"),
    "darwin-arm64": ("cloudflared-darwin-arm64.tgz", 20120113, "9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3"),
    "darwin-amd64": ("cloudflared-darwin-amd64.tgz", 22082726, "f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97"),
    "linux-amd64": ("cloudflared-linux-amd64", 40733367, "758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2"),
    "linux-arm64": ("cloudflared-linux-arm64", 38129246, "4dcab96c353485a9b7f3919c2762f2875560553469460c821a696b6f16e2d947"),
    "linux-armhf": ("cloudflared-linux-armhf", 37465584, "b27d4805874a1731e11ef0830a586e3bc522fd17530c3feecc897897fcb6d7ab"),
}
PLACES = ("/opt/homebrew/bin/cloudflared", "/usr/local/bin/cloudflared", r"C:\Program Files (x86)\cloudflared\cloudflared.exe", r"C:\Program Files\cloudflared\cloudflared.exe")
WINDOWS = os.name == "nt"


class Trouble(Exception):
    """Something to tell the person, in words that help."""


def this_computer():
    machine = platform.machine().lower()
    kind = {"x86_64": "amd64", "amd64": "amd64", "arm64": "arm64", "aarch64": "arm64", "armv7l": "armhf", "armv8l": "armhf"}.get(machine, machine)
    if WINDOWS:
        return "windows-amd64" if kind in ("amd64", "arm64") else "windows-" + kind      # (Windows on ARM runs programs for amd64)
    return "%s-%s" % ("darwin" if sys.platform == "darwin" else "linux", kind)


def ours(data):
    """Where our own copy is kept. Its version is part of the place, so that a newer OpenEtude fetches a newer one."""
    return os.path.join(data, "cloudflared", VERSION, "cloudflared.exe" if WINDOWS else "cloudflared")


def find(data):
    """cloudflared on this computer, or None. (MUSIC_TUTOR_CLOUDFLARED names one that is in none of the usual places.)"""
    named = os.environ.get("MUSIC_TUTOR_CLOUDFLARED")
    if named:
        return named if os.path.isfile(named) else None
    own = ours(data)
    if os.path.isfile(own):
        return own                                                    # (its contents were checked when it was fetched)
    older = sorted(glob.glob(os.path.join(glob.escape(data), "cloudflared", "*", os.path.basename(own))), reverse=True)      # good enough until the newer one is there
    there = shutil.which("cloudflared")
    if there and os.path.dirname(os.path.abspath(there)) == os.getcwd():
        there = None                                                  # (Windows looks in the folder one happens to be in, too: anything may lie there)
    return there or next((p for p in (*PLACES, *older) if os.path.isfile(p)), None)


def size():
    """How much would be fetched, in megabytes."""
    return round(FILES.get(this_computer(), ("", 0, ""))[1] / 1e6)


def _by_python(url, path, most, say):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=30) as r, open(path, "wb") as f:   # nosec B310 - an https address written above  # nosemgrep
        done = 0
        while True:
            piece = r.read(1 << 18)
            if not piece:
                return
            done += len(piece)
            if done > most:
                raise Trouble("What arrived is larger than Cloudflare's file, so it was thrown away. Try again later.")
            f.write(piece)
            say(done)


def _by_curl(url, path, most, say):
    """The computer's own curl. A new Windows PC gets the certificates of the web's authorities only when its own programs need them, so
    Python may not know GitHub's yet; curl does."""
    curl = shutil.which("curl")
    if not curl:
        raise OSError("no curl")
    p = subprocess.Popen([curl, "-fsSL", "--proto", "=https", "--max-filesize", str(most), "--connect-timeout", "30", "--speed-time", "60", "--speed-limit", "1000", "-o", path, url],
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000 if WINDOWS else 0)
    while p.poll() is None:
        time.sleep(0.3)
        if os.path.exists(path):
            say(os.path.getsize(path))
    if p.returncode:
        raise OSError("curl ended with %d" % p.returncode)


def get(data, say=lambda done, whole: None):
    """Fetch cloudflared for this computer, check it, and return where it is. say(done, whole) hears how far it is."""
    if os.environ.get("MUSIC_TUTOR_CLOUDFLARED"):
        raise Trouble("MUSIC_TUTOR_CLOUDFLARED names a file that isn't there.")
    kind = this_computer()
    if kind not in FILES:
        raise Trouble("Cloudflare has no program for this kind of computer (%s)." % kind)
    name, whole, digest = FILES[kind]
    target, url = ours(data), PAGE % (VERSION, name)
    folder = os.path.dirname(target)
    mark = "%d-%s" % (os.getpid(), secrets.token_hex(4))              # names of its own: two may be fetching at the same time
    part, new = os.path.join(folder, "download-%s.part" % mark), os.path.join(folder, "checked-%s.part" % mark)
    try:
        os.makedirs(folder, exist_ok=True)
        for left in glob.glob(os.path.join(glob.escape(folder), "*.part")):       # from one that was cut off
            try:
                if time.time() - os.path.getmtime(left) > 3600:
                    os.remove(left)
            except OSError:
                pass
        try:
            _by_python(url, part, whole, lambda done: say(done, whole))
        except (urllib.error.URLError, ssl.SSLError, TimeoutError, ConnectionError, OSError) as first:
            if getattr(first, "errno", None) == 28:                  # (the disk is full: curl can't help)
                raise
            _by_curl(url, part, whole, lambda done: say(done, whole))
        check = hashlib.sha256()
        with open(part, "rb") as f:
            for piece in iter(lambda: f.read(1 << 20), b""):
                check.update(piece)
        if check.hexdigest() != digest:
            raise Trouble("What arrived isn't the file that Cloudflare published, so it was thrown away. Try again later.")
        if name.endswith(".tgz"):                                     # one file is taken out, whatever else is in it
            with tarfile.open(part, "r:gz") as t:
                inside = next((m for m in t if m.isfile() and os.path.basename(m.name) == "cloudflared"), None)
                if not inside:
                    raise Trouble("Cloudflare's file doesn't hold the program. Try again later.")
                with t.extractfile(inside) as a, open(new, "wb") as b:
                    shutil.copyfileobj(a, b)
        else:
            os.replace(part, new)
        os.chmod(new, stat.S_IRWXU)                                   # it may be run, and only from this account
        os.replace(new, target)
        for old in os.listdir(os.path.dirname(folder)):               # the versions before
            if old != VERSION:
                shutil.rmtree(os.path.join(os.path.dirname(folder), old), ignore_errors=True)
        return target
    except OSError as e:
        if getattr(e, "errno", None) == 28:
            raise Trouble("There isn't enough room on the disk for Cloudflare's program (%d MB)." % size()) from e
        raise Trouble("Cloudflare's program could not be fetched. Is this computer connected to the internet?") from e
    finally:
        for left in (part, new):
            try:
                os.remove(left)
            except OSError:
                pass


def main():
    data = os.environ.get("MUSIC_TUTOR_DATA")
    if not data:                                                      # (as server.py does it)
        import edition
        named = edition.read_settings().get("data")
        data = os.path.join(os.path.dirname(os.path.abspath(__file__)), named if isinstance(named, str) and named.strip() else "data")
    data = os.path.abspath(data)
    there = find(data)
    if there:
        print("cloudflared is on this computer: " + there)
        return 0
    if "--ask" in sys.argv:
        print("Allow remote connectivity? Note: This uses a Cloudflare tunnel to connect to your system.")
        print("Please review their privacy policy here: https://www.cloudflare.com/privacypolicy/")
        try:
            if input("Download Cloudflare's program cloudflared from its page at GitHub (%d MB)? [y/N] " % size()).strip().lower() not in ("y", "yes"):
                return 1
        except EOFError:
            return 1
    told = [-1]

    def say(done, whole):
        tenth = done * 10 // whole
        if tenth > told[0]:
            told[0] = tenth
            print("  %d%% of %d MB" % (tenth * 10, round(whole / 1e6)), flush=True)
    try:
        print("Fetching cloudflared %s ..." % VERSION, flush=True)
        print("It is there now: " + get(data, say))
        return 0
    except Trouble as e:
        print(e)
        return 1


if __name__ == "__main__":
    sys.exit(main())
