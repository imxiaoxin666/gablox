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


def write_xp3(entries):
    """最小合法的 XP3 v2.28 归档（未压缩数据 + 未压缩索引 + adlr），供 KRKR 夹具使用。"""
    out = bytearray(bytes.fromhex("5850330d0a200a1a8b6701"))
    idx_pos = len(out)
    out += struct.pack("<Q", 0)
    files = []
    for name, data in entries:
        off = len(out)
        out += data
        files.append((name, off, len(data)))
    index_off = len(out)
    index = bytearray()
    for name, off, size in files:
        nm = name.encode("utf-16-le")
        info = struct.pack("<IQQH", 0, size, size, len(nm) // 2) + nm
        seg = struct.pack("<IQQQ", 0, off, size, size)
        adl = struct.pack("<I", zlib.adler32(data) & 0xFFFFFFFF)
        body = (b"info" + struct.pack("<Q", len(info)) + info
                + b"segm" + struct.pack("<Q", len(seg)) + seg
                + b"adlr" + struct.pack("<Q", 4) + adl)
        index += b"File" + struct.pack("<Q", len(body)) + body
    out += bytes([0]) + index
    struct.pack_into("<Q", out, idx_pos, index_off)
    return bytes(out)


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

    # --- Ren'Py 官方 Web 导出包（最小夹具：index.html + renpy.wasm / renpy.js / game.zip） ---
    inner = base / "_inner_game.zip"
    write_zip(inner, [("script.rpy", b"label start://n    return\n"), ("script.rpyc", b"RENPY-RPYC")])
    game_zip = inner.read_bytes()
    inner.unlink()
    renpy_index = """<!doctype html><html><head><meta charset="utf-8"><title>renpyweb fixture</title></head>
<body style="margin:0;background:#0b1030;color:#9fe8ff"><div id="v" style="font:20px sans-serif;padding:18px">RENPYWEB_BOOT</div>
<script>
(async function () {
  try {
    var r = await fetch('game.zip'); var b = await r.arrayBuffer();
    var wf = await fetch('renpy.wasm'); var wb = await wf.arrayBuffer();
    var ok = WebAssembly.validate(new Uint8Array(wb));
    document.getElementById('v').textContent = 'RENPYWEB_OK ' + r.headers.get('content-type') + ' ' + b.byteLength + ' wasm=' + wf.ok + '/' + ok;
  } catch (e) { document.getElementById('v').textContent = 'RENPYWEB_ERR ' + e.message; }
})();
</script></body></html>"""
    write_zip(base / "renpyweb.zip", [
        ("星灯Web/index.html", renpy_index.encode("utf-8")),
        ("星灯Web/renpy.js", b"/* renpy loader stub for fixture */"),
        ("星灯Web/renpy-pre.js", b"/* renpy pre stub */"),
        ("星灯Web/renpy.wasm", b"\x00asm\x01\x00\x00\x00"),
        ("星灯Web/renpy.data", b"RENPY-DATA-FIXTURE"),
        ("星灯Web/game.zip", game_zip),
        ("星灯Web/web-presplash.jpg", b"\xff\xd8\xff\xe0fixture"),
    ])
    print("renpyweb.zip:", (base / "renpyweb.zip").stat().st_size, "bytes")

    # --- Monogatari 作品（最小夹具：index.html + js/monogatari.js + css/monogatari.css） ---
    write_zip(base / "monogatari.zip", [
        ("星灯物语Mono/index.html", b"""<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="css/monogatari.css"></head>
<body><div id="v">MONOGATARI_BOOT</div><script src="js/monogatari.js"></script></body></html>"""),
        ("星灯物语Mono/js/monogatari.js", b"document.getElementById('v').textContent = 'MONOGATARI_OK';"),
        ("星灯物语Mono/css/monogatari.css", b"#v { color: rgb(255, 200, 80); font: 20px sans-serif; padding: 18px; }"),
    ])
    print("monogatari.zip:", (base / "monogatari.zip").stat().st_size, "bytes")

    # --- NScripter 最小夹具（0.txt + default.ttf 占位；由内置 OnscripterYuri WASM 内核运行） ---
    ons_script = (
        "*define\n"
        "game\n"
        "*start\n"
        "\u300cONScripter WASM OK!\u300d\n"
        "end\n"
    )
    write_zip(base / "nscript.zip", [
        ("星灯物语ONS/0.txt", ons_script.encode("utf-8")),
    ])
    print("nscript.zip:", (base / "nscript.zip").stat().st_size, "bytes")

    # --- VNDS 最小夹具（info.txt + script.zip，由内置 VNDS-LOVE / LÖVE WASM 运行） ---
    vnds_inner = base / "_vnds_script.zip"
    write_zip(vnds_inner, [
        ("script.txt", "# start\n~ Hello from VNDS!\n~ This is the GalBox WASM fixture.\n".encode("utf-8")),
    ])
    write_zip(base / "vnds.zip", [
        ("星灯物语VNDS/info.txt", "Title: \u661f\u706f\u7269\u8bed VNDS\nAuthor: GalBox\nDescription: VNDS fixture\n".encode("utf-8")),
        ("星灯物语VNDS/script.zip", vnds_inner.read_bytes()),
    ])
    vnds_inner.unlink()
    print("vnds.zip:", (base / "vnds.zip").stat().st_size, "bytes")

    # --- RealLive 最小夹具（Gameexe.ini + Seen.txt；由内置 rlvm WASM 内核运行） ---
    write_zip(base / "reallive.zip", [
        ("星灯物语RL/Gameexe.ini", b"[Options]\n#NAME.000=StarLight\n#WIN_TITLE=StarLight\n"),
        ("星灯物语RL/Seen.txt", b"#TITLEINFO\n#0\n"),
    ])
    print("reallive.zip:", (base / "reallive.zip").stat().st_size, "bytes")

    # --- KRKR（最小合法 XP3 v2.28：data.xp3 内含 startup.tjs；由内置 Kirikiroid2 WASM 运行） ---
    xp3 = write_xp3([
        ("startup.tjs", b"// GalBox KRKR fixture\nSystem.inform(\"GalBox KRKR fixture\");\n"),
        ("readme.txt", b"GalBox KRKR fixture archive\n"),
    ])
    write_zip(base / "krkr-xp3.zip", [
        ("星灯物语KRKR/data.xp3", xp3),
    ])
    print("krkr-xp3.zip:", (base / "krkr-xp3.zip").stat().st_size, "bytes; data.xp3:", len(xp3), "bytes")

    # --- Siglus 最小夹具（假 Scene.pck + Gameexe.ini：只能验证「识别 → 启动 → 内核 running」） ---
    write_zip(base / "siglus.zip", [
        ("星灯物语Siglus/Scene.pck", b"GALBOX-SIGLUS-FIXTURE-SCENE-PCK" + b"\x00" * 64),
        ("星灯物语Siglus/Gameexe.ini", b"#SCREEN_SIZE = 1280, 720\n"),
    ])
    print("siglus.zip:", (base / "siglus.zip").stat().st_size, "bytes")

    # --- RPG Maker VX Ace 假包（只用于验证「识别但不导入」的拦截弹层） ---
    write_zip(base / "rgss3a.zip", [
        ("星灯物语RGSS/Game.rgss3a", b"RGSSAD\x00\x03\x00\x00\x00\x00"),
        ("星灯物语RGSS/Game.exe", b"MZ" + b"\x00" * 30),
    ])
    print("rgss3a.zip:", (base / "rgss3a.zip").stat().st_size, "bytes")

    # --- Ren'Py 原生工程最小夹具（Ren'Py 7 语法：game/script.rpy + options.rpy + script_version.txt） ---
    renpy_script = """label start:
    $ renpy.block_rollback()
    "GALBOX RENPY OK"
    return
"""
    renpy_options = """init -2 python:
    config.name = "StarLight"
    config.version = "0.1"
    config.has_sound = False
    config.has_music = False
    config.has_voice = False
"""
    write_zip(base / "renpy.zip", [
        ("星灯物语RenPy/game/script_version.txt", b"(7, 6, 1)\n"),
        ("星灯物语RenPy/game/script.rpy", renpy_script.encode("utf-8")),
        ("星灯物语RenPy/game/options.rpy", renpy_options.encode("utf-8")),
    ])
    print("renpy.zip:", (base / "renpy.zip").stat().st_size, "bytes")

    # --- LUCA System（PROTOTYPE）夹具：假 files/SCRIPT.PAK（只验证识别 → 启动 → 内核报错链路） ---
    write_zip(base / "luca.zip", [
        ("星灯物语Luca/files/SCRIPT.PAK", b"GALBOX-LUCA-FIXTURE" + b"\x00" * 64),
        ("星灯物语Luca/files/DATA.PAK", b"GALBOX-LUCA-DATA" + b"\x00" * 32),
    ])
    print("luca.zip:", (base / "luca.zip").stat().st_size, "bytes")

    # --- Umineko Project（onscripter-ru）夹具：default.cfg + en.file + game.hash ---
    write_zip(base / "umineko.zip", [
        ("星灯物语Umineko/default.cfg", b"[Game]\ngame-script = en.file\n"),
        ("星灯物语Umineko/en.file", b"GALBOX-UMINEKO-FIXTURE" + b"\x00" * 32),
        ("星灯物语Umineko/game.hash", b"GALBOX-UMINEKO-HASH"),
    ])
    print("umineko.zip:", (base / "umineko.zip").stat().st_size, "bytes")


if __name__ == "__main__":
    main()
