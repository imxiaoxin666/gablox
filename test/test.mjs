import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const L = require('../lib.js');
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log('  ok  -', msg); } else { fail++; console.log('  FAIL-', msg); } }

// --- engine detection ---
ok(L.detectEngine(['G/data.xp3', 'G/readme.txt']) === 'krkr', 'krkr via .xp3');
ok(L.detectEngine(['G/nscript.dat', 'G/arc.nsa']) === 'nscript', 'nscript via nscript.dat');
ok(L.detectEngine(['G/renpy/main.py', 'G/game/script.rpyc']) === 'renpy', 'renpy');
ok(L.detectEngine(['G/js/rpg_core.js', 'G/index.html']) === 'rpgmv', 'rpgmv');
ok(L.detectEngine(['G/js/rmmz_core.js', 'G/index.html']) === 'rpgmz', 'rpgmz');
ok(L.detectEngine(['G/Game.rgss3a']) === 'rpgmvxace', 'vx ace');
ok(L.detectEngine(['G/Game.rgss2a']) === 'rpgmvx', 'vx');
ok(L.detectEngine(['G/tyrano/tyrano.js', 'G/index.html']) === 'tyrano', 'tyrano');
ok(L.detectEngine(['G/data/scenario/a.ks']) === 'tyrano', 'tyrano .ks');
ok(L.detectEngine(['G/index.html', 'G/js/app.js']) === 'html5', 'html5');
ok(L.detectEngine(['G/Build/game.wasm', 'G/index.html']) === 'unityweb', 'unityweb');
ok(L.detectEngine(['G/game.swf']) === 'flash', 'flash');
ok(L.detectEngine(['G/game.pck', 'G/game.wasm', 'G/index.html']) === 'godotweb', 'godotweb');
ok(L.detectEngine(['G/Game.exe', 'G/foo.bin']) === 'unknown', 'unknown');

// --- engine adaptation v2: signatures ---
ok(L.detectEngine(['G/nscript.___', 'G/arc.nsa']) === 'nscript', 'nscript via encrypted nscript.___');
ok(L.detectEngine(['G/data/system/Config.tjs', 'G/index.html']) === 'tyrano', 'tyrano via data/system/config.tjs');
ok(L.detectEngine(['G/Build/game.wasm.br', 'G/index.html']) === 'unityweb', 'unityweb via brotli build');
ok(L.detectEngine(['G/Build/game.framework.js', 'G/index.html']) === 'unityweb', 'unityweb via framework.js');
ok(L.detectEngine(['G/Build/web.data.unityweb', 'G/index.html']) === 'unityweb', 'unityweb via .unityweb');
ok(L.detectEngine(['G/www/js/rpg_core.js', 'G/www/index.html']) === 'rpgmv', 'rpgmv www layout');
ok(L.detectEngine(['G/game/script.rpym', 'G/game/script.rpyc']) === 'renpy', 'renpy via .rpym');
ok(L.detectEngine(['G/WebGAL/index.js', 'G/index.html']) === 'webgal', 'webgal via WebGAL/ dir');
ok(L.detectEngine(['G/index.html', 'G/js/app.js']) === 'html5', 'plain html5 still html5');

// --- engine adaptation v2: flash entry + profiles ---
ok(L.findFlashEntry(['G/data/a.swf', 'G/index.swf', 'G/extra/b.swf']) === 'G/index.swf', 'flash prefers named shallow swf');
ok(L.findFlashEntry(['G/z.swf', 'G/main.swf']) === 'G/main.swf', 'flash prefers main.swf at same depth');
ok(L.findFlashEntry(['G/bin/start.swf', 'G/bin/other.swf']) === 'G/bin/start.swf', 'flash prefers start.swf deeper dir');
ok(L.findFlashEntry(['G/readme.txt']) === null, 'flash entry none');
ok(L.entryFor('flash', ['G/index.html', 'G/movie.swf']) === 'G/movie.swf', 'entryFor flash picks swf');
ok(L.entryFor('html5', ['G/index.html', 'G/movie.swf']) === 'G/index.html', 'entryFor web picks html (engine given)');
ok(L.isRunnable('flash', 'G/movie.swf') === true, 'flash runnable with swf entry');
ok(L.isRunnable('flash', null) === false, 'flash not runnable without entry');
ok(L.isRunnable('renpy', 'game/script.rpyc') === true, 'renpy now runnable via official web runtime');
ok(L.engineProfile('flash').runtime === 'ruffle', 'flash profile runtime ruffle');
ok(L.engineProfile('godotweb').isolated === true && L.engineProfile('unityweb').heavy === true, 'godot/unity profile flags');
ok(L.engineProfile('renpy').runtime === 'wasm' && L.engineProfile('renpy').heavy === true, 'renpy profile wasm+heavy');
ok(L.engineProfile('unknown').runtime === 'none', 'unknown profile none');
ok(L.mimeOf('G/movie.swf') === 'application/x-shockwave-flash', 'swf mime');
ok(L.engineInfo('flash').status === 'ready', 'flash catalog status ready');
ok(L.ENGINES.filter(e => e.status === 'ready').length === 10, '10 ready engines (incl. nscript, krkr, renpy)');
ok(L.ENGINES.filter(e => e.status === 'beta').length === 7, '7 beta engines (unityweb, godotweb, renpyweb, reallive, vnds, siglus, prototype)');
ok(L.ENGINES.filter(e => e.status === 'next').length === 0, 'no engines left in next tier');
ok(L.ENGINES.length === 52, '52 engines in catalog');
ok(L.RUNNABLE.length === 17 && ['nscript','reallive','vnds','krkr','siglus','renpy','prototype'].every(k => L.RUNNABLE.indexOf(k) !== -1), '17 runnable engines incl. renpy + prototype');

// --- engine adaptation v6: Ren'Py 原生工程（官方 Web 运行时）+ LUCA System（PROTOTYPE）+ Umineko（onscripter-ru） ---
ok(L.engineInfo('renpy').status === 'ready' && L.engineInfo('prototype').status === 'beta', 'renpy ready / prototype beta');
ok(L.detectEngine(['G/game/script.rpyc', 'G/game/archive.rpa']) === 'renpy', 'renpy native project detected');
ok(L.detectEngine(['G/game/script.rpy', 'G/game/options.rpy']) === 'renpy', 'renpy via game/*.rpy');
ok(L.detectEngine(['G/game/script_version.txt', 'G/game/script.rpyc']) === 'renpy', 'renpy via script_version.txt');
ok(L.detectEngine(['G/renpy/__init__.py', 'G/game/script.rpyc']) === 'renpy', 'renpy full engine folder');
ok(L.entryFor('renpy', ['G/game/script.rpyc', 'G/game/archive.rpa']) === 'G/game/script.rpyc', 'renpy entry game/script.rpyc');
ok(L.entryFor('renpy', ['G/game/scripts.rpa', 'G/readme.txt']) === 'G/game/scripts.rpa', 'renpy entry falls back to rpa');
ok(L.isRunnable('renpy', L.entryFor('renpy', ['G/game/script.rpyc'])) === true, 'renpy runnable');
ok(L.wasmRuntimeFor('renpy', []) === 'renpy', 'wasmRuntimeFor renpy');
ok(L.detectEngine(['G/index.html', 'G/renpy.wasm', 'G/game.zip']) === 'renpyweb', 'web export still renpyweb (not renpy)');
ok(L.isRunnable('renpyweb', 'G/index.html') === true, 'renpyweb still runnable');
ok(L.detectEngine(['G/files/SCRIPT.PAK', 'G/files/OTHER.PAK']) === 'prototype', 'luca via files/SCRIPT.PAK');
ok(L.detectEngine(['G/SCRIPT.PAK', 'G/OTHER.PAK']) === 'prototype', 'luca via root SCRIPT.PAK');
ok(L.entryFor('prototype', ['G/files/SCRIPT.PAK', 'G/files/DATA.PAK']) === 'G/files/SCRIPT.PAK', 'prototype entry SCRIPT.PAK');
ok(L.isRunnable('prototype', L.entryFor('prototype', ['G/files/SCRIPT.PAK'])) === true, 'prototype runnable');
ok(L.wasmRuntimeFor('prototype', []) === 'luca', 'wasmRuntimeFor prototype -> luca');
ok(L.engineProfile('prototype').runtime === 'wasm' && L.engineProfile('prototype').heavy === false, 'prototype profile wasm');
ok(L.detectEngine(['G/default.cfg', 'G/en.file', 'G/game.hash']) === 'nscript', 'umineko detected as nscript');
ok(L.isOnsRu(['G/default.cfg', 'G/en.file', 'G/game.hash']) === true, 'isOnsRu true');
ok(L.wasmRuntimeFor('nscript', ['G/default.cfg', 'G/en.file', 'G/game.hash']) === 'onsru', 'umineko -> onsru runtime');
ok(L.entryFor('nscript', ['G/default.cfg', 'G/en.file', 'G/game.hash']) === 'G/game.hash', 'umineko entry game.hash');
ok(L.isRunnable('nscript', L.entryFor('nscript', ['G/default.cfg', 'G/en.file', 'G/game.hash'])) === true, 'umineko runnable via nscript');
ok(L.detectEngine(['G/0.txt', 'G/arc.nsa']) === 'nscript' && L.wasmRuntimeFor('nscript', ['G/0.txt']) === 'ons', 'plain nscript still ons');
ok(L.engineInfo('prototype').name.includes('LUCA'), 'prototype catalog name mentions LUCA');

// --- engine adaptation v5: KRKR (Kirikiroid2 WASM) + Siglus (siglus_rs WASM) ---
ok(L.engineInfo('krkr').status === 'ready' && L.engineInfo('siglus').status === 'beta', 'krkr ready / siglus beta');
ok(L.entryFor('krkr', ['G/K/big.xp3', 'G/K/data.xp3', 'G/K/bgm.xp3']) === 'G/K/data.xp3', 'krkr entry prefers data.xp3');
ok(/^G\/K\/[^/]+\.xp3$/.test(L.entryFor('krkr', ['G/K/bgm.xp3', 'G/K/game.xp3']) || ''), 'krkr entry falls back to an xp3 at the shallowest level');
ok(L.isRunnable('krkr', L.entryFor('krkr', ['G/data.xp3'])) === true, 'krkr runnable with xp3');
ok(L.entryFor('siglus', ['G/S/Scene.pck', 'G/S/Gameexe.ini']) === 'G/S/Scene.pck', 'siglus entry Scene.pck');
ok(L.entryFor('siglus', ['G/S/extra/SceneEN.pck', 'G/S/Gameexe.ini']) === 'G/S/extra/SceneEN.pck' || L.entryFor('siglus', ['G/S/extra/SceneEN.pck', 'G/S/Gameexe.ini']) === 'G/S/Gameexe.ini', 'siglus localized SceneEN.pck has entry');
ok(L.isRunnable('siglus', L.entryFor('siglus', ['G/Scene.pck'])) === true, 'siglus runnable with Scene.pck');
ok(L.detectEngine(['G/data.xp3', 'G/readme.txt']) === 'krkr', 'krkr still detected via xp3');
ok(L.wasmRuntimeFor('krkr', []) === 'krkr' && L.wasmRuntimeFor('siglus', []) === 'siglus', 'wasmRuntimeFor krkr + siglus');
ok(L.engineProfile('krkr').runtime === 'wasm' && L.engineProfile('krkr').isolated === true && L.engineProfile('krkr').heavy === true, 'krkr profile wasm+isolated+heavy');
ok(L.engineProfile('siglus').runtime === 'wasm' && L.engineProfile('siglus').heavy === true, 'siglus profile wasm+heavy');
ok(L.isRunnable('rpgmvxace', 'Game.exe') === false && L.isRunnable('rpgmvx', 'Game.exe') === false, 'rpgmvx / rpgmvxace still not runnable');

// --- engine adaptation v4: WASM runtimes (OnscripterYuri / rlvm / VNDS-LOVE / Ponscripter) ---
ok(L.engineInfo('nscript').status === 'ready' && L.engineInfo('reallive').status === 'beta' && L.engineInfo('vnds').status === 'beta', 'wasm engine catalog statuses');
ok(L.detectEngine(['G/nscript.dat', 'G/arc.nsa']) === 'nscript', 'nscript via nscript.dat');
ok(L.detectEngine(['G/0.txt', 'G/arc.sar']) === 'nscript', 'nscript via 0.txt + sar');
ok(L.detectEngine(['G/pscript.dat', 'G/0.utf']) === 'nscript', 'ponscripter still nscript engine');
ok(L.detectEngine(['G/Gameexe.ini', 'G/Seen.txt']) === 'reallive', 'reallive via Gameexe.ini + Seen.txt');
ok(L.detectEngine(['G/Gameexe.ini', 'G/bg.g00']) === 'reallive', 'reallive via Gameexe.ini + g00');
ok(L.detectEngine(['G/Seen.txt', 'G/index.html']) === 'html5', 'seen.txt alone is not reallive');
ok(L.detectEngine(['G/info.txt', 'G/script.zip']) === 'vnds', 'vnds via info.txt + script.zip');
ok(L.detectEngine(['G/info.txt', 'G/script/script.txt']) === 'vnds', 'vnds via info.txt + script dir');
ok(L.detectEngine(['G/info.txt', 'G/index.html']) === 'html5', 'info.txt alone is not vnds');
ok(L.detectEngine(['G/Scene.pck']) === 'siglus', 'siglus via Scene.pck (not godot)');
ok(L.wasmRuntimeFor('nscript', ['G/0.txt']) === 'ons' && L.wasmRuntimeFor('nscript', ['G/pscript.dat']) === 'pons', 'nscript runtime picks ons vs pons');
ok(L.wasmRuntimeFor('reallive', []) === 'rlvm' && L.wasmRuntimeFor('vnds', []) === 'vnds' && L.wasmRuntimeFor('html5', ['index.html']) === null, 'wasmRuntimeFor mapping');
ok(L.isRunnable('nscript', L.entryFor('nscript', ['G/0.txt'])) === true, 'nscript runnable with 0.txt');
ok(L.isRunnable('nscript', L.entryFor('nscript', ['G/readme.md'])) === false, 'nscript not runnable without script');
ok(L.isRunnable('reallive', L.entryFor('reallive', ['G/Gameexe.ini', 'G/Seen.txt'])) === true, 'reallive runnable');
ok(L.isRunnable('vnds', L.entryFor('vnds', ['G/info.txt', 'G/script.zip'])) === true, 'vnds runnable');
ok(L.entryFor('reallive', ['G/KINETICDATA/Gameexe.ini', 'G/KINETICDATA/Seen.txt']) === 'G/KINETICDATA/Gameexe.ini', 'reallive entry in subfolder');
ok(L.engineProfile('nscript').runtime === 'wasm' && L.engineProfile('reallive').heavy === true && L.engineProfile('vnds').runtime === 'wasm', 'wasm engine profiles');
ok(L.titleFrom('nscript.zip', ['星灯物语ONS/0.txt']) === '星灯物语ONS', 'nscript title from wrapper dir');

// --- engine adaptation v3: Ren'Py Web export + Monogatari ---
ok(L.detectEngine(['G/index.html', 'G/renpy.wasm', 'G/game.zip']) === 'renpyweb', 'renpyweb via renpy.wasm + game.zip');
ok(L.detectEngine(['G/index.html', 'G/renpy.wasm.gz', 'G/renpy.data.gz', 'G/renpy.js']) === 'renpyweb', 'renpyweb via precompressed wasm/data');
ok(L.detectEngine(['G/index.html', 'G/renpy.js', 'G/renpy-pre.js', 'G/game.zip']) === 'renpyweb', 'renpyweb via renpy.js + game.zip');
ok(L.isRenPyWebExport(['G/renpy.wasm']) === false, 'renpyweb requires index.html');
ok(L.detectEngine(['G/js/monogatari.js', 'G/css/monogatari.css', 'G/index.html']) === 'monogatari', 'monogatari via js/monogatari.js');
ok(L.detectEngine(['G/monogatari.css', 'G/index.html']) === 'monogatari', 'monogatari via css basename');
ok(L.detectEngine(['G/renpy/game/script.rpy', 'G/game/script.rpyc']) === 'renpy', 'native renpy project still renpy');
ok(L.detectEngine(['G/index.html', 'G/js/app.js', 'G/style.css']) === 'html5', 'html5 without monogatari markers');
ok(L.engineInfo('renpyweb').status === 'beta' && L.engineInfo('renpyweb').name.includes('Web'), 'renpyweb catalog beta');
ok(L.isRunnable('renpyweb', 'G/index.html') === true && L.isRunnable('renpyweb', null) === false, 'renpyweb runnable only with entry');
ok(L.isRunnable('monogatari', 'G/index.html') === true, 'monogatari runnable');
ok(L.engineProfile('renpyweb').runtime === 'web' && L.engineProfile('renpyweb').heavy === true, 'renpyweb profile web+heavy');
ok(L.mimeOf('G/game.zip') === 'application/zip', 'zip mime');
ok(L.entryFor('renpyweb', ['G/index.html', 'G/renpy.js']) === 'G/index.html', 'renpyweb entry index.html');
ok(L.titleFrom('renpyweb.zip', ['星灯Web/index.html', '星灯Web/renpy.wasm']) === '星灯Web', 'renpyweb zip title from wrapper folder');

// --- titleFrom: 单顶层目录优先，其余回退压缩包名 ---
ok(L.titleFrom('flash.zip', ['星灯夜话/readme.txt', '星灯夜话/game.swf']) === '星灯夜话', 'titleFrom single wrapper folder');
ok(L.titleFrom('flash.zip', ['星灯夜话/game.swf', 'flash.zip/extra.swf']) === 'flash', 'titleFrom mixed top-level falls back to zip name');
ok(L.titleFrom('tyrano-full.zip', ['index.html', 'data/scenario/a.ks']) === 'tyrano-full', 'titleFrom root files falls back to zip name');
ok(L.titleFrom('my_game.zip', ['game/index.html', 'game/js/app.js']) === 'my game', 'titleFrom generic folder falls back to zip name');
ok(L.titleFrom('folder', ['星灯物语\\index.html']) === '星灯物语', 'titleFrom backslash paths');
ok(L.titleFrom('', []) === '未命名作品', 'titleFrom empty');

// --- entry ---
ok(L.findEntry(['G/tyrano/index.html', 'G/index.html', 'G/sub/index.html']) === 'G/index.html', 'prefers shallow index.html');
ok(L.findEntry(['G/a/tyrano/index.html', 'G/a/pages/index.html']) === 'G/a/pages/index.html', 'ignores tyrano internal html');
ok(L.findEntry(['G/readme.txt']) === null, 'no entry');
ok(L.isRunnable('rpgmvxace', 'index.html') === false, 'rpgmvxace not runnable');
ok(L.isRunnable('tyrano', 'G/index.html') === true, 'tyrano runnable');
ok(L.encodePath('星灯 01/a b#.png') === '%E6%98%9F%E7%81%AF%2001/a%20b%23.png', 'encodePath');
ok(L.isJunkPath('__MACOSX/._a') && L.isJunkPath('G/.DS_Store') && !L.isJunkPath('G/a.txt'), 'junk paths');

// --- unzip deflate ---
const buf1 = fs.readFileSync('test/tmp/tyrano.zip');
const entries = await L.unzip(buf1.buffer.slice(buf1.byteOffset, buf1.byteOffset + buf1.byteLength));
const map = new Map(entries.map(e => [e.path, e]));
ok(entries.length === 5, 'unzip deflate entries keep raw list (got ' + entries.length + ')');
ok(entries.filter(e => !L.isJunkPath(e.path)).length === 4, 'isJunkPath filters __MACOSX apple-double');
ok(map.get('星灯物语/index.html') && await map.get('星灯物语/index.html').blob.text() === '<html>ok</html>', 'utf8 chinese name + content');
ok(map.get('星灯物语/data/scenario/scene1.ks') && (await map.get('星灯物语/data/scenario/scene1.ks').blob.text()).includes('星灯'), 'deflate text content');
ok(map.get('星灯物语/data/bg/room 01.png').blob.size === 108, 'binary blob size 108');
const paths = entries.map(e => e.path);
ok(L.detectEngine(paths) === 'tyrano', 'detect from zip paths');
ok(L.findEntry(paths) === '星灯物语/index.html', 'entry from zip paths');

// --- unzip stored ---
const buf2 = fs.readFileSync('test/tmp/stored.zip');
const e2 = await L.unzip(buf2.buffer.slice(buf2.byteOffset, buf2.byteOffset + buf2.byteLength));
ok(e2.length === 3, 'unzip stored count');
const m2 = new Map(e2.map(e => [e.path, e]));
ok(await m2.get('Game/js/rpg_core.js').blob.text() === '// mv', 'stored content');

// --- errors ---
try { await L.unzip(new Uint8Array([1,2,3])); ok(false, 'bad zip throws'); } catch (e) { ok(true, 'bad zip throws: ' + e.message); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
