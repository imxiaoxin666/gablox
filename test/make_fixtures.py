"""生成测试用最小 SWF（未压缩 FWS，AS 字节码为空，仅背景色 + 1 帧）并打包成 ZIP 夹具。
用法: python test/make_fixtures.py   （在 galbox/ 目录下运行）
"""
import struct
import zlib
import zipfile
from pathlib import Path


def make_swf(width=320, height=240, bg=(11, 16, 36), version=6, fps=12):
    nbits = 15
    vals = [0, width * 20, 0, height * 20]
    bits = format(nbits, "05b") + "".join(format(v & 0x7FFF, "015b") for v in vals)
    while len(bits) % 8:
        bits += "0"
    rect = bytes(int(bits[i:i + 8], 2) for i in range(0, len(bits), 8))
    body = rect
    body += struct.pack("<HH", fps << 8, 1)          # FrameRate, FrameCount
    body += struct.pack("<H", (9 << 6) | 3) + bytes(bg)  # SetBackgroundColor
    body += struct.pack("<H", 1 << 6)                # ShowFrame
    body += b"\x00\x00"                              # End
    total = 8 + len(body)
    return b"FWS" + bytes([version]) + struct.pack("<I", total) + body


def write_zip(path: Path, entries):
    """entries: list of (name, bytes)；仅 store 方式，文件名 UTF-8 标志置位。"""
    out = bytearray()
    central = bytearray()
    for name, data in entries:
        raw = name.encode("utf-8")
        crc = zlib.crc32(data) & 0xFFFFFFFF
        offset = len(out)
        out += struct.pack("<IHHHHHIIIHH", 0x04034B50, 20, 0x0800, 0, 0, 0, crc, len(data), len(data), len(raw), 0)
        out += raw + data
        central += struct.pack("<IHHHHHHIIIHHHHHII", 0x02014B50, 20, 20, 0x0800, 0, 0, 0, crc, len(data), len(data), len(raw), 0, 0, 0, 0, 0, offset)
        central += raw
    end = struct.pack("<IHHHHIIH", 0x06054B50, 0, 0, len(entries), len(entries), len(central), len(out), 0)
    path.write_bytes(bytes(out) + bytes(central) + end)


def main():
    base = Path(__file__).resolve().parent / "tmp"
    base.mkdir(parents=True, exist_ok=True)
    swf = make_swf()
    (base / "sample.swf").write_bytes(swf)
    write_zip(base / "flash.zip", [
        ("星灯夜话/readme.txt", "test flash package\n".encode("utf-8")),
        ("星灯夜话/game.swf", swf),
        ("星灯夜话/extra/menu.swf", make_swf(bg=(40, 20, 60))),
    ])
    print("flash.zip:", (base / "flash.zip").stat().st_size, "bytes; swf:", len(swf), "bytes")


if __name__ == "__main__":
    main()
