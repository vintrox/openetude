"""The Python that the installers bring along, so that nobody has to install it first. Used by build_windows.py and build_mac.py.

One version for Windows and Mac, with where it comes from and its SHA-256:
    Windows    the official embeddable package from python.org (its programs are signed by the Python Software Foundation)
    Mac        python-build-standalone (https://github.com/astral-sh/python-build-standalone), for Apple silicon and for Intel:
               python.org has no Python for Macs that can be put inside an app
Each is downloaded once into tools/cache/ (kept out of Git) and checked every time it is used.

When Python publishes security fixes, take the newest release of the same version here: a release page on python.org lists the SHA-256 of
"Windows embeddable package (64-bit)", and the GitHub release shows one beside each file ("install_only_stripped").
"""
import hashlib
import os
import sys
import urllib.request

VERSION = "3.14.11"
SHORT = ".".join(VERSION.split(".")[:2])              # 3.14
_MAC = "https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.14.11%2B20261215-"
FILES = {
    "windows": ("https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip", "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964"),
    "arm64": (_MAC + "aarch64-apple-darwin-install_only_stripped.tar.gz", "31560ea435133f1f81691492e56a84471e618ce242a835eb87e24c79c57c993c"),
    "x86_64": (_MAC + "x86_64-apple-darwin-install_only_stripped.tar.gz", "9e108fdb39f20ebcd1e618c3ece8d34e9b98731429e5f81729c867e94604b191"),
}
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache")


def package(which):
    """The path of one of these files, downloaded if it isn't here yet. Stops if it isn't exactly the file named above."""
    url, sha = FILES[which]
    path = os.path.join(CACHE, url.rsplit("/", 1)[1].replace("%2B", "+"))
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        print("Downloading %s ..." % url)
        urllib.request.urlretrieve(url, path + ".part")   # nosec B310 - the fixed https addresses above  # nosemgrep
        os.replace(path + ".part", path)
    with open(path, "rb") as f:
        if hashlib.sha256(f.read()).hexdigest() != sha:
            sys.exit("Stopped: %s isn't the file it should be (its SHA-256 differs). Delete it and try again." % path)
    return path
