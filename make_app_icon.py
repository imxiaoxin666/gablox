#!/usr/bin/env python3
"""Generate the GalBox app icon (1024x1024 PNG, opaque, no alpha) without third-party deps.

Usage: python tools/make_app_icon.py <output.png> [size]
"""
import math
import struct
import sys
import zlib


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def smooth(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def mix(c1, c2, t):
    return tuple(c1[i] + (c2[i] - c1[i]) * t for i in range(3))


def make_icon(size, path):
    def px(x, y):
        u, v = x / size, y / size
        # Diagonal gradient: deep navy -> violet.
        t = clamp(u * 0.55 + v * 0.75)
        col = mix((10, 15, 38), (88, 56, 232), t)
        col = mix(col, (30, 10, 70), 0.35 * (1 - u))
        # Soft radial glow behind the crescent.
        d = math.hypot(u - 0.5, v - 0.46)
        g = max(0.0, 1 - d / 0.62)
        col = mix(col, (120, 90, 255), 0.35 * g * g)
        # Crescent: big disc minus an offset disc.
        r1, r2 = 0.205, 0.185
        m1 = smooth(r1 + 0.008, r1 - 0.008, math.hypot(u - 0.5, v - 0.455))
        m2 = smooth(r2 + 0.008, r2 - 0.008, math.hypot(u - 0.565, v - 0.405))
        col = mix(col, (245, 243, 255), clamp(m1 - m2))

        def star(sx, sy, r):
            return smooth(r, r * 0.15, math.hypot(u - sx, v - sy))

        s = max(
            star(0.665, 0.42, 0.030),
            star(0.73, 0.55, 0.019),
            star(0.60, 0.66, 0.015),
            star(0.30, 0.27, 0.014),
            star(0.78, 0.28, 0.011),
        )
        col = mix(col, (255, 236, 180), clamp(s))
        # Bottom vignette.
        col = mix(col, (5, 8, 22), 0.35 * smooth(0.72, 1.05, v))
        return tuple(int(clamp(c, 0, 255)) for c in col)

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw += bytes(px(x, y))

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8-bit RGB, no alpha
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
        f.write(chunk(b"IEND", b""))


if __name__ == "__main__":
    out = sys.argv[1]
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
    make_icon(n, out)
    print("wrote", out, n)
