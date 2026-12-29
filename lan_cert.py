"""A certificate for this computer, for phones and tablets at home (server.py --lan), where there is no openssl to make one: on Windows.

Browsers only allow the microphone on a secure page, so other devices need https, and https needs a certificate. This makes a self-signed
one, with a key on the elliptic curve P-256, which every browser takes. It follows the published standards: SEC 1 (the curve and its
signature, ECDSA) and RFC 5280 (what a certificate looks like). It runs once, to write the two files. The encryption itself is done by
Python's own ssl module, as always. Standard library only.
"""
import base64
import hashlib
import ipaddress
import secrets
import time

# The curve P-256: y² = x³ - 3x + b, modulo P; G generates its N points (FIPS 186-4, D.1.2.3).
P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
G = (0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296, 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5)
DAYS = 825                                            # the longest that Apple's devices accept


def plus(a, b):
    """The sum of two points of the curve (None is the zero point)."""
    if a is None or b is None:
        return a or b
    if a[0] == b[0]:
        if (a[1] + b[1]) % P == 0:
            return None
        slope = (3 * a[0] * a[0] - 3) * pow(2 * a[1], -1, P)
    else:
        slope = (b[1] - a[1]) * pow(b[0] - a[0], -1, P)
    x = (slope * slope - a[0] - b[0]) % P
    return x, (slope * (a[0] - x) - a[1]) % P


def times(k, point):
    out = None
    while k:
        if k & 1:
            out = plus(out, point)
        point, k = plus(point, point), k >> 1
    return out


def sign(key, message):
    """An ECDSA signature with SHA-256: two numbers."""
    digest = int.from_bytes(hashlib.sha256(message).digest(), "big")
    while True:
        k = secrets.randbelow(N - 1) + 1              # a new secret number for every signature
        r = times(k, G)[0] % N
        s = pow(k, -1, N) * (digest + r * key) % N
        if r and s:
            return r, s


# ---- how certificates are written down (DER) ----
def der(tag, *parts):
    body = b"".join(parts)
    size = bytes([len(body)]) if len(body) < 128 else bytes([128 + (len(body).bit_length() + 7) // 8]) + len(body).to_bytes((len(body).bit_length() + 7) // 8, "big")
    return bytes([tag]) + size + body


def sequence(*parts):
    return der(0x30, *parts)


def number(n):
    return der(0x02, n.to_bytes(n.bit_length() // 8 + 1, "big"))


def bits(data):
    return der(0x03, b"\0", data)


def name_of(dotted):
    """An object identifier, such as 2.5.29.17."""
    first, second, *rest = map(int, dotted.split("."))
    out = bytearray([40 * first + second])
    for n in rest:
        part = [n & 127]
        while n > 127:
            n >>= 7
            part.insert(0, 128 | n & 127)
        out += bytes(part)
    return der(0x06, bytes(out))


def moment(seconds):
    t = time.gmtime(seconds)
    return der(0x17, time.strftime("%y%m%d%H%M%SZ", t).encode()) if t.tm_year < 2050 else der(0x18, time.strftime("%Y%m%d%H%M%SZ", t).encode())


def pem(kind, data):
    text = base64.b64encode(data).decode()
    return "-----BEGIN %s-----\n%s\n-----END %s-----\n" % (kind, "\n".join(text[i:i + 64] for i in range(0, len(text), 64)), kind)


def make(ip, names):
    """(certificate, private key) for this address and these names, as the text of two .pem files."""
    key = secrets.randbelow(N - 1) + 1
    x, y = times(key, G)
    point = b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")
    curve, ecdsa = name_of("1.2.840.10045.3.1.7"), sequence(name_of("1.2.840.10045.4.3.2"))
    who = sequence(der(0x31, sequence(name_of("2.5.4.3"), der(0x0C, b"OpenEtude"))))
    now = time.time()
    where = sequence(der(0x87, ipaddress.ip_address(ip).packed), *[der(0x82, n.encode("ascii")) for n in names])
    extras = sequence(sequence(name_of("2.5.29.17"), der(0x04, where)),                                      # the addresses it is for
                      sequence(name_of("2.5.29.37"), der(0x04, sequence(name_of("1.3.6.1.5.5.7.3.1")))))     # for a web server
    body = sequence(der(0xA0, number(2)), number(secrets.randbits(120) + 1), ecdsa, who, sequence(moment(now - 86400), moment(now + (DAYS - 1) * 86400)), who,
                    sequence(sequence(name_of("1.2.840.10045.2.1"), curve), bits(point)), der(0xA3, extras))
    certificate = sequence(body, ecdsa, bits(sequence(*map(number, sign(key, body)))))
    private = sequence(number(1), der(0x04, key.to_bytes(32, "big")), der(0xA0, curve), der(0xA1, bits(point)))
    return pem("CERTIFICATE", certificate), pem("EC PRIVATE KEY", private)
