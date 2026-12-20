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
ok(L.isRunnable('renpy', 'game/script.rpyc') === false, 'renpy still native-only');
ok(L.engineProfile('flash').runtime === 'ruffle', 'flash profile runtime ruffle');
ok(L.engineProfile('godotweb').isolated === true && L.engineProfile('unityweb').heavy === true, 'godot/unity profile flags');
ok(L.engineProfile('renpy').runtime === 'native', 'renpy profile native');
ok(L.engineProfile('unknown').runtime === 'none', 'unknown profile none');
ok(L.mimeOf('G/movie.swf') === 'application/x-shockwave-flash', 'swf mime');
ok(L.engineInfo('flash').status === 'ready', 'flash catalog status ready');
ok(L.ENGINES.filter(e => e.status === 'ready').length === 7, '7 ready engines');
ok(L.ENGINES.filter(e => e.status === 'beta').length === 2, '2 beta engines (unityweb, godotweb)');
ok(L.RUNNABLE.length === 9 && L.RUNNABLE.indexOf('flash') !== -1, '9 runnable engines incl. flash');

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
ok(L.isRunnable('krkr', 'index.html') === false, 'krkr not runnable');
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
