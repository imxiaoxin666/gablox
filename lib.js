/* GalBox shared core: engine catalog, detection, zip reader, mime. Works in browser and Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GalLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIME = {
    html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
    js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
    css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
    txt: 'text/plain; charset=utf-8', xml: 'application/xml; charset=utf-8',
    svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
    mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
    aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg',
    mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', m4v: 'video/mp4', mov: 'video/quicktime',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', eot: 'application/vnd.ms-fontobject',
    wasm: 'application/wasm', map: 'application/json', csv: 'text/csv; charset=utf-8',
    swf: 'application/x-shockwave-flash', zip: 'application/zip', mjs: 'text/javascript; charset=utf-8'
  };

  function extOf(p) {
    var b = String(p || '').split('/').pop();
    var i = b.lastIndexOf('.');
    return i > 0 ? b.slice(i + 1).toLowerCase() : '';
  }
  function mimeOf(p) { return MIME[extOf(p)] || 'application/octet-stream'; }

  /* Engine catalog. status: ready=本版可运行 | beta=Web 导出可试 | next=下一批原生内核 | plan=后续规划/暂缓 */
  var ENGINES = [
    { key: 'html5', name: 'HTML5', status: 'ready', note: '自包含网页 / Canvas / WebGL 视觉小说，整目录或 ZIP 导入即可' },
    { key: 'tyrano', name: 'TyranoScript', status: 'ready', note: 'HTML5 系引擎，tyrano/ 运行时与 data/scenario/*.ks 随游戏目录自带' },
    { key: 'webgal', name: 'WebGAL', status: 'ready', note: 'HTML5 系现代视觉小说引擎，webgal/ 运行时 + game/ 剧本' },
    { key: 'monogatari', name: 'Monogatari', status: 'ready', note: 'HTML5 系引擎，按 HTML5 作品运行' },
    { key: 'rpgmv', name: 'RPG Maker MV', status: 'ready', note: '需为 Web 导出（含 www/index.html 与 js/rpg_core.js）；存档写入 IndexedDB' },
    { key: 'rpgmz', name: 'RPG Maker MZ', status: 'ready', note: 'HTML5 系，js/rmmz_core.js' },
    { key: 'unityweb', name: 'Unity（WebGL）', status: 'beta', note: '仅 WebGL 导出包（Build/*.wasm|data，兼容 .br/.gz/.unityweb）；性能取决于作品体积' },
    { key: 'godotweb', name: 'Godot（Web）', status: 'beta', note: '仅 Web 导出包（.pck + .wasm）；已开启跨源隔离，兼容多线程导出' },
    { key: 'flash', name: 'Adobe Flash', status: 'ready', note: '内置 Ruffle 0.8（WASM）运行 .swf；AS1/AS2 兼容良好，AS3 部分支持' },
    { key: 'krkr', name: 'KRKR', status: 'ready', note: '内置 Kirikiroid2（WebAssembly）运行 .xp3 作品（data.xp3 等）：按需读取归档、多线程（跨源隔离），含对商业作品常用插件 DLL 的重实现；内核约 30 MB，iOS 16.4+' },
    { key: 'nscript', name: 'NScripter（ONScripter）', status: 'ready', note: '内置 OnscripterYuri（WASM）运行 nscript.dat / 0.txt / .nsa 游戏（GBK 与 Shift-JIS 自动识别）；Umineko Project（default.cfg + *.file + game.hash）自动改用 onscripter-ru 内核，按需切片读取' },
    { key: 'renpy', name: 'Ren\'Py', status: 'ready', note: '内置官方 Ren\'Py Web 运行时（8.5.3 / 7.8.7，WASM），直接运行原生 Ren\'Py 作品目录（game/*.rpyc、.rpa，兼容 6.99–8.x）；按需分块读取 + 音频 / 纹理内存回收，适配 iPhone；Live2D 不支持' },
    { key: 'renpyweb', name: 'Ren\'Py（Web 导出）', status: 'beta', note: '官方 Web（WASM）导出包：含 index.html 与 renpy.wasm / renpy.data / game.zip，按静态站点直接运行；未做 Web 导出的原生 Ren\'Py 工程走内置 Ren\'Py 运行时（renpy）' },
    { key: 'reallive', name: 'RealLive', status: 'beta', note: '内置 rlvm（WASM）运行 Gameexe.ini + Seen.txt 的 RealLive 作品（Kanon / Air / Clannad / Little Busters 等，兼容性受 rlvm 限制）' },
    { key: 'avg32', name: 'AVG32', status: 'plan' },
    { key: 'uk2', name: 'UK2', status: 'plan' },
    { key: 'siglus', name: 'SiglusEngine', status: 'beta', note: '内置 siglus_rs（Rust→WASM）运行 Scene*.pck + Gameexe 的 SiglusEngine 作品（Little Busters! / Rewrite+ / Summer Pockets 等）；兼容性仍在完善，内核约 16 MB' },
    { key: 'prototype', name: 'PROTOTYPE（LUCA System）', status: 'beta', note: '内置 LUCA System 运行时（Rust→WASM）：直接运行 Prototype 的 LUCA 作品（含 files/SCRIPT.PAK，如 Little Busters! English Edition）；按需读取 .PAK 区段，无多线程' },
    { key: 'qlie', name: 'QLIE', status: 'plan' },
    { key: 'entis', name: 'EntisGLS', status: 'plan' },
    { key: 'softpal', name: 'SoftPAL', status: 'plan' },
    { key: 'yuris', name: 'YU-RIS', status: 'plan' },
    { key: 'leaf', name: 'Leaf', status: 'plan' },
    { key: 'n2', name: 'N2System', status: 'plan' },
    { key: 'cat', name: 'CatSystem2', status: 'plan' },
    { key: 'artemis', name: 'Artemis', status: 'plan' },
    { key: 'ai6win', name: 'ai6win', status: 'plan' },
    { key: 'snnn', name: 'SystemNNN', status: 'plan' },
    { key: 'pymo', name: 'PyMO', status: 'plan' },
    { key: 'pixel', name: 'Pixel Game Maker MV', status: 'plan' },
    { key: 'vnds', name: 'VNDS', status: 'beta', note: '内置 VNDS-LOVE（LÖVE WASM）运行 info.txt + script.zip 的 VNDS 移植作品；进入后点作品封面开始，用方向键 + 确定选择' },
    { key: 'unity', name: 'Unity（原生包）', status: 'plan', note: '原生 il2cpp 包无法通用兼容，仅 WebGL 导出可运行' },
    { key: 'aiswin', name: 'AISWIN', status: 'plan' },
    { key: 'mages', name: 'MAGES.', status: 'plan' },
    { key: 'will', name: 'WILL / AdvHD', status: 'plan' },
    { key: 'hsp3', name: 'HSP3', status: 'plan' },
    { key: 'ikura', name: 'Ikura GDL', status: 'plan' },
    { key: 'majiro', name: 'Majiro', status: 'plan' },
    { key: 'diesel', name: 'Diesel', status: 'plan' },
    { key: 'shiina', name: 'ShiinaRio', status: 'plan' },
    { key: 'musica', name: 'Musica', status: 'plan' },
    { key: 'cmvs', name: 'CMVS / CVNS', status: 'plan' },
    { key: 'fvp', name: 'FVP', status: 'plan' },
    { key: 'godot', name: 'Godot（原生包）', status: 'plan', note: '仅 Web 导出包可运行' },
    { key: 'bgi', name: 'BGI / Ethornell', status: 'plan' },
    { key: 'rscript', name: 'RScript', status: 'plan' },
    { key: 'rpgmvx', name: 'RPG Maker VX', status: 'plan', note: 'RGSS2 脚本运行时，非 Web 技术栈' },
    { key: 'rpgmvxace', name: 'RPG Maker VX Ace', status: 'plan', note: 'RGSS3 脚本运行时，非 Web 技术栈' },
    { key: 'alice4', name: 'AliceSystem4', status: 'plan' },
    { key: 'alice35', name: 'AliceSystem3.5', status: 'plan' },
    { key: 'alice3', name: 'AliceSystem3', status: 'plan' },
    { key: 'unknown', name: '未识别', status: 'plan' }
  ];
  var ENGINE_MAP = {};
  ENGINES.forEach(function (e) { ENGINE_MAP[e.key] = e; });
  function engineInfo(key) { return ENGINE_MAP[key] || ENGINE_MAP.unknown; }
  function engineName(key) { return engineInfo(key).name; }

  var RUNNABLE = ['html5', 'tyrano', 'webgal', 'monogatari', 'rpgmv', 'rpgmz', 'unityweb', 'godotweb', 'flash', 'renpyweb', 'nscript', 'reallive', 'vnds', 'krkr', 'siglus', 'renpy', 'prototype'];

  /* 每引擎的适配配置：runtime = web(页面 iframe) | ruffle(内置 Flash 运行器) | native(原生内核，待接入)
     isolated = 需要 SharedArrayBuffer / 跨源隔离（SW 已统一加 COOP+COEP）
     heavy = 首次加载体积大，加载文案走慢速提示 */
  var PROFILES = {
    html5: { runtime: 'web', tags: ['WebGL / Canvas', '直接用内置 Web 运行时'] },
    tyrano: { runtime: 'web', tags: ['HTML5 系', '.ks 剧本', 'entry: index.html'] },
    webgal: { runtime: 'web', tags: ['HTML5 系', 'webgal/ 运行时'] },
    monogatari: { runtime: 'web', tags: ['HTML5 系', 'monogatari.js', 'entry: index.html'] },
    rpgmv: { runtime: 'web', tags: ['需 Web 导出', 'IndexedDB 存档'] },
    rpgmz: { runtime: 'web', tags: ['需 Web 导出', 'IndexedDB 存档'] },
    unityweb: { runtime: 'web', isolated: true, heavy: true, tags: ['WebGL', 'WASM', '跨源隔离', '需 WebGL 导出'] },
    godotweb: { runtime: 'web', isolated: true, heavy: true, tags: ['WASM', '跨源隔离', '.pck 直读'] },
    flash: { runtime: 'ruffle', tags: ['Ruffle 0.8 WASM', 'AS1 / AS2', 'AS3 部分支持'] },
    krkr: { runtime: 'wasm', isolated: true, heavy: true, tags: ['Kirikiroid2 WASM', '.xp3 按需读取', '多线程·跨源隔离', '内核约 30 MB', 'iOS 16.4+'] },
    nscript: { runtime: 'wasm', heavy: true, tags: ['OnscripterYuri WASM', 'Umineko → onscripter-ru', 'nscript.dat / 0.txt / .nsa', 'GBK·Shift-JIS 自动识别', '按需读取文件'] },
    renpy: { runtime: 'wasm', heavy: true, tags: ['官方 Web 运行时 8.5.3 / 7.8.7', '直接运行原生工程', '按需分块读取 + LRU 缓存', '音频 / 纹理内存回收'] },
    prototype: { runtime: 'wasm', heavy: false, tags: ['LUCA System WASM', 'files/SCRIPT.PAK', '按需读取 .PAK', '无多线程'] },
    renpyweb: { runtime: 'web', heavy: true, tags: ['官方 Web 导出', 'WASM', '存档在浏览器'] },
    reallive: { runtime: 'wasm', heavy: true, tags: ['rlvm WASM 内核', 'Gameexe.ini + Seen.txt', '按需读取文件', 'IDBFS 存档'] },
    vnds: { runtime: 'wasm', heavy: false, tags: ['VNDS-LOVE · LÖVE WASM', 'info.txt + script.zip', '触屏方向键选择'] },
    siglus: { runtime: 'wasm', heavy: true, tags: ['siglus_rs WASM', 'Scene*.pck + Gameexe', '内核约 16 MB'] }
  };
  function engineProfile(key) { return PROFILES[key] || { runtime: 'none', tags: [] }; }

  function isJunkPath(p) {
    var s = String(p || '').replace(/\\/g, '/');
    var segs = s.split('/');
    var base = segs[segs.length - 1];
    if (!base) return true;
    if (segs.indexOf('__MACOSX') !== -1) return true;
    if (base === '.DS_Store' || base === 'Thumbs.db' || base === 'desktop.ini') return true;
    if (base.charAt(0) === '.' && base.charAt(1) === '_') return true;
    return false;
  }

  function detectEngine(paths) {
    var ls = paths.map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    var bases = ls.map(function (p) { return p.split('/').pop(); });
    function hasBase(b) { return bases.indexOf(b) !== -1; }
    function some(re) { return ls.some(function (p) { return re.test(p); }); }

    if (some(/\.xp3$/)) return 'krkr';
    if (hasBase('nscript.dat') || hasBase('nscript.___') || hasBase('nscr_sec.dat') || hasBase('onscript.nt2') || hasBase('onscript.nt3')
        || hasBase('pscript.dat') || hasBase('0.utf') || hasBase('0.txt') || hasBase('00.txt') || some(/\.(nsa|ns2|ns3|sar)$/)
        || isOnsRu(paths)) return 'nscript';
    if (isRealLive(paths)) return 'reallive';
    if (isVnds(paths)) return 'vnds';
    if (some(/(^|\/)scene[^\/]*\.pck$/)) return 'siglus';
    if (isLuca(paths)) return 'prototype';
    if (some(/(^|\/)renpy\//) || some(/(^|\/)game\/[^/]+\.(rpyc?|rpymc?|rpyb?)$/) || some(/(^|\/)game\/script_version\.txt$/) || some(/\.rpa$/)) return 'renpy';
    if (some(/(^|\/)js\/rmmz_[a-z_]+\.js$/) || hasBase('rmmz_core.js')) return 'rpgmz';
    if (some(/(^|\/)js\/rpg_[a-z_]+\.js$/) || hasBase('rpg_core.js')) return 'rpgmv';
    if (some(/\.rgss3a$/) || hasBase('rgss301.dll') || hasBase('rgss300.dll')) return 'rpgmvxace';
    if (some(/\.rgss2a$/) || hasBase('rgss202j.dll') || hasBase('rgss200j.dll')) return 'rpgmvx';
    if (some(/(^|\/)tyrano\/[^/]+\.js$/) || some(/(^|\/)data\/system\/config\.tjs$/) || some(/\.(ks|ks\.bin)$/)) return 'tyrano';
    if (some(/(^|\/)webgal[^/]*\//) || some(/\/webgal[^/]*\.js$/)) return 'webgal';
    if (some(/\.swf$/)) return 'flash';
    if (some(/(^|\/)build\/[^/]+\.(wasm|data|framework\.js|loader\.js)(\.br|\.gz)?$/) || some(/\.unityweb$/) || hasBase('unityloader.js')) return 'unityweb';
    if (some(/\.pck$/)) {
      if (some(/\.wasm$/) || hasBase('index.html')) return 'godotweb';
      return 'godot';
    }
    if (isRenPyWebExport(paths)) return 'renpyweb';
    if (some(/(^|\/)monogatari[^\/]*\.(js|css)$/) || hasBase('monogatari.js') || hasBase('monogatari.css')) return 'monogatari';
    if (hasBase('index.html') || hasBase('index.htm')) return 'html5';
    return 'unknown';
  }

  /* Ren'Py 官方 Web（WASM）导出包：有 index.html，且带 renpy 的 wasm/data 引擎文件或 renpy.js + game.zip；
     与需要原生内核的 Ren'Py 工程（renpy/ 目录、game/*.rpyc、.rpa）区分开 */
  function isRenPyWebExport(paths) {
    var ls = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    var bases = ls.map(function (p) { return p.split('/').pop(); });
    function hasBase(b) { return bases.indexOf(b) !== -1; }
    function some(re) { return ls.some(function (p) { return re.test(p); }); }
    if (!hasBase('index.html') && !hasBase('index.htm')) return false;
    if (some(/(^|\/)renpy[^\/]*\.(wasm|data)(\.gz)?$/)) return true;
    var packed = hasBase('game.zip') || hasBase('game.data') || hasBase('renpy.zip') || hasBase('game.tar.gz');
    if (packed && (hasBase('renpy.js') || hasBase('renpy-pre.js'))) return true;
    return false;
  }

  /* RealLive：Gameexe.ini + Seen.txt（部分版本在 KINETICDATA / REALLIVEDATA 子目录里） */
  function isRealLive(paths) {
    var ls = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    var bases = ls.map(function (p) { return p.split('/').pop(); });
    var hasExe = bases.indexOf('gameexe.ini') !== -1;
    var hasSeen = bases.indexOf('seen.txt') !== -1;
    var hasG00 = ls.some(function (p) { return /\.g00$/.test(p); });
    return hasSeen ? (hasExe || hasG00) : (hasExe && hasG00);
  }

  /* VNDS 移植作品：info.txt + 脚本（script/、script.zip、script.txt 或资源包） */
  function isVnds(paths) {
    var ls = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    var bases = ls.map(function (p) { return p.split('/').pop(); });
    if (bases.indexOf('info.txt') === -1) return false;
    var hasScript = bases.indexOf('script.zip') !== -1 || bases.indexOf('script.txt') !== -1
      || ls.some(function (p) { return /(^|\/)script\//.test(p); });
    var hasPacks = bases.indexOf('background.zip') !== -1 || bases.indexOf('background/') !== -1
      || bases.indexOf('sound.zip') !== -1 || bases.indexOf('foreground.zip') !== -1;
    return hasScript || (hasPacks && bases.indexOf('icon.png') !== -1);
  }

  /* Umineko Project 发行格式（onscripter-ru 专用）：default.cfg + 编译后的 *.file 剧本 + game.hash */
  function isOnsRu(paths) {
    var ls = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    var bases = ls.map(function (p) { return p.split('/').pop(); });
    return bases.indexOf('game.hash') !== -1 && (ls.some(function (p) { return /\.file$/.test(p); }) || bases.indexOf('default.cfg') !== -1);
  }

  /* LUCA System（Prototype 复刻版）：游戏根下 files/*.PAK（典型 files/SCRIPT.PAK） */
  function isLuca(paths) {
    var ls = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    return ls.some(function (p) { return /(^|\/)files\/[^\/]+\.pak$/.test(p); }) || ls.some(function (p) { return p.split('/').pop() === 'script.pak'; });
  }

  /* NScripter 变体：Umineko Project 走 onscripter-ru；Ponscripter 读 UTF-8 脚本（pscript.dat / 0.utf / *.pscript）；其余走 ONScripter */
  function nscriptRuntime(paths) {
    var ls = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); });
    var bases = ls.map(function (p) { return p.split('/').pop(); });
    if (isOnsRu(ls)) return 'onsru';
    if (bases.indexOf('pscript.dat') !== -1 || bases.indexOf('0.utf') !== -1 || ls.some(function (p) { return /\.(pscript|utf)$/.test(p); })) return 'pons';
    return 'ons';
  }

  /* 需要内置 WASM 运行器（不是普通 iframe 网页）的引擎：返回运行器 key，否则 null */
  function wasmRuntimeFor(engineKey, paths) {
    if (engineKey === 'reallive') return 'rlvm';
    if (engineKey === 'nscript') return nscriptRuntime(paths || []);
    if (engineKey === 'vnds') return 'vnds';
    if (engineKey === 'krkr') return 'krkr';
    if (engineKey === 'siglus') return 'siglus';
    if (engineKey === 'renpy') return 'renpy';
    if (engineKey === 'prototype') return 'luca';
    return null;
  }

  function findEntry(paths) {
    var best = null, bestScore = Infinity;
    paths.forEach(function (raw) {
      var p = String(raw).replace(/\\/g, '/');
      var low = p.toLowerCase();
      var base = low.split('/').pop();
      if (base !== 'index.html' && base !== 'index.htm') return;
      if (/\/(tyrano|renpy|engine|js|styles?|static|node_modules)\//.test(low)) return;
      var depth = low.split('/').length;
      var score = depth * 1000 + p.length;
      if (score < bestScore) { bestScore = score; best = p; }
    });
    return best;
  }

  /* Flash 作品：选出最像主影片的 .swf（浅层优先，index/main/game/start 等命名加权） */
  function findFlashEntry(paths) {
    var best = null, bestScore = Infinity;
    paths.forEach(function (raw) {
      var p = String(raw).replace(/\\/g, '/');
      var low = p.toLowerCase();
      var base = low.split('/').pop();
      if (!/\.swf$/.test(base)) return;
      if (/(^|\/)__macosx\//.test(low) || base.charAt(0) === '.') return;
      var depth = low.split('/').length;
      var name = base.slice(0, -4);
      var bonus = 0;
      if (/^(index|main|game|start|play|movie|home)$/.test(name)) bonus -= 4000;
      else if (/^(index|main|game|start)/.test(name)) bonus -= 1500;
      var score = depth * 10000 + bonus + p.length;
      if (score < bestScore) { bestScore = score; best = p; }
    });
    return best;
  }

  /* 按引擎选择入口：Flash 取 .swf，其余 Web 引擎取最浅的 index.html */
  /* WASM 运行器引擎没有 index.html：入口取标志文件（只是占位，用来判定“可运行”与定位作品根） */
  function findWasmEntry(engineKey, paths) {
    var want;
    if (engineKey === 'reallive') want = ['gameexe.ini', 'seen.txt'];
    else if (engineKey === 'nscript') want = ['nscript.dat', 'nscript.___', 'nscr_sec.dat', 'onscript.nt2', 'onscript.nt3', 'pscript.dat', '0.utf', '0.txt', '00.txt'];
    else if (engineKey === 'vnds') want = ['info.txt', 'script.zip', 'script.txt'];
    else if (engineKey === 'krkr') want = ['data.xp3', 'startup.xp3', 'patch.xp3'];
    else if (engineKey === 'siglus') want = ['scene.pck', 'gameexe.dat', 'gameexe.ini'];
    else want = [];
    var list = (paths || []).map(function (p) { return String(p).replace(/\\/g, '/'); });
    if (engineKey === 'nscript' && isOnsRu(list)) {
      var uWant = ['game.hash', 'default.cfg'];
      for (var u = 0; u < uWant.length; u++) {
        for (var v = 0; v < list.length; v++) {
          if (list[v].toLowerCase().split('/').pop() === uWant[u]) return list[v];
        }
      }
      for (var w = 0; w < list.length; w++) { if (/\.file$/i.test(list[w])) return list[w]; }
      return null;
    }
    if (engineKey === 'renpy' || engineKey === 'prototype') {
      var res = engineKey === 'renpy'
        ? [/(^|\/)game\/[^/]+\.(rpyc?|rpymc?)$/i, /(^|\/)game\/script_version\.txt$/i, /\.rpa$/i, /(^|\/)script_version\.txt$/i]
        : [/(^|\/)files\/[^/]+\.pak$/i, /(^|\/)script\.pak$/i, /\.pak$/i];
      for (var r = 0; r < res.length; r++) {
        var hit = null;
        for (var k2 = 0; k2 < list.length; k2++) {
          if (!res[r].test(list[k2])) continue;
          if (!hit || list[k2].split('/').length < hit.split('/').length) hit = list[k2];
        }
        if (hit) return hit;
      }
      return null;
    }
    for (var i = 0; i < want.length; i++) {
      var hit = null;
      for (var j = 0; j < list.length; j++) {
        if (list[j].toLowerCase().split('/').pop() === want[i]) {
          if (!hit || list[j].split('/').length < hit.split('/').length) hit = list[j];
        }
      }
      if (hit) return hit;
    }
    // krkr / siglus 没有约定文件名时，退回：最浅的 .xp3 / Scene*.pck
    if (engineKey === 'krkr' || engineKey === 'siglus') {
      var re = engineKey === 'krkr' ? /\.xp3$/i : /(^|\/)scene[^\/]*\.pck$/i;
      var best = null;
      for (var k = 0; k < list.length; k++) {
        if (!re.test(list[k].toLowerCase())) continue;
        if (!best || list[k].split('/').length < best.split('/').length) best = list[k];
      }
      if (best) return best;
    }
    return null;
  }

  function entryFor(engineKey, paths) {
    if (engineKey === 'flash') return findFlashEntry(paths);
    if (engineKey === 'reallive' || engineKey === 'nscript' || engineKey === 'vnds' || engineKey === 'krkr' || engineKey === 'siglus' || engineKey === 'renpy' || engineKey === 'prototype') return findWasmEntry(engineKey, paths);
    return findEntry(paths);
  }

  function isRunnable(engineKey, entry) {
    return !!entry && RUNNABLE.indexOf(engineKey) !== -1;
  }

  function encodePath(p) {
    return String(p).replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }

  function cleanTitle(s) {
    var t = String(s || '').replace(/\.zip$/i, '').replace(/_+/g, ' ').trim();
    if (!t) t = '未命名作品';
    return t.length > 60 ? t.slice(0, 60) + '…' : t;
  }

  /* 导入时的展示名：压缩包/文件夹内如果只有一个顶层目录，就用目录名（通常才是作品名），否则回退到压缩包名 */
  var GENERIC_DIR = /^(game|games|www|build|dist|app|data|files?|resources?|html5|web|export|release|debug|content|assets?|src|public|out)$/i;
  function titleFrom(sourceName, paths) {
    var list = (paths || []).filter(Boolean);
    var top = null, single = list.length > 0;
    for (var i = 0; i < list.length && single; i++) {
      var norm = String(list[i]).replace(/\\/g, '/').replace(/^\/+/, '');
      var seg = norm.split('/')[0];
      if (!seg || seg === norm) { single = false; break; }
      if (top === null) top = seg;
      else if (top !== seg) { single = false; break; }
    }
    if (single && top && top.length >= 2 && !GENERIC_DIR.test(top)) return cleanTitle(top);
    return cleanTitle(sourceName || (list[0] ? list[0].split('/')[0] : ''));
  }

  /* ---------- ZIP (store / deflate), no ZIP64, no encryption ---------- */
  function decodeName(bytes, utf8Flag) {
    try {
      if (utf8Flag) return new TextDecoder('utf-8').decode(bytes);
      var s = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return s;
    } catch (e) {
      try { return new TextDecoder('gbk').decode(bytes); } catch (e2) { return new TextDecoder('utf-8').decode(bytes); }
    }
  }

  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('当前浏览器不支持解压（需要 iOS 16.4+ 的 Safari）');
    }
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([u8]).stream().pipeThrough(ds);
    return await new Response(stream).arrayBuffer();
  }

  async function unzip(arrayBuffer) {
    var buf = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    var view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    var len = buf.byteLength;
    if (len < 22) throw new Error('不是有效的 ZIP 文件');
    var eocd = -1;
    var scanStart = Math.max(0, len - 22 - 65535);
    for (var i = len - 22; i >= scanStart; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 结构损坏：找不到目录结尾（是否为分卷/加密压缩包？）');
    var total = view.getUint16(eocd + 10, true);
    var cdSize = view.getUint32(eocd + 12, true);
    var cdOff = view.getUint32(eocd + 16, true);
    if (cdOff === 0xffffffff || cdSize === 0xffffffff) throw new Error('暂不支持 ZIP64 超大压缩包');
    if (cdOff + cdSize > len) throw new Error('ZIP 结构损坏：目录偏移异常');

    var entries = [];
    var p = cdOff;
    for (var n = 0; n < total; n++) {
      if (p + 46 > len || view.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP 目录项损坏');
      var flags = view.getUint16(p + 8, true);
      var method = view.getUint16(p + 10, true);
      var compSize = view.getUint32(p + 20, true);
      var uncompSize = view.getUint32(p + 24, true);
      var nameLen = view.getUint16(p + 28, true);
      var extraLen = view.getUint16(p + 30, true);
      var commentLen = view.getUint16(p + 32, true);
      var localOff = view.getUint32(p + 42, true);
      var nameBytes = buf.subarray(p + 46, p + 46 + nameLen);
      var name = decodeName(nameBytes, (flags & 0x800) !== 0).replace(/\\/g, '/');
      p += 46 + nameLen + extraLen + commentLen;

      if (!name || name.slice(-1) === '/') continue;
      if (name.charAt(0) === '/' || name.indexOf('..') !== -1) continue;
      if (flags & 0x1) throw new Error('不支持带密码的 ZIP，请先解压后重新压缩');
      if (compSize === 0xffffffff || localOff === 0xffffffff || uncompSize === 0xffffffff) throw new Error('暂不支持 ZIP64 超大压缩包');
      if (method !== 0 && method !== 8) throw new Error('不支持的压缩方式（method=' + method + '），请用标准 ZIP');

      if (localOff + 30 > len || view.getUint32(localOff, true) !== 0x04034b50) throw new Error('ZIP 本地文件头损坏');
      var lNameLen = view.getUint16(localOff + 26, true);
      var lExtraLen = view.getUint16(localOff + 28, true);
      var dataStart = localOff + 30 + lNameLen + lExtraLen;
      if (dataStart + compSize > len) throw new Error('ZIP 数据不完整');

      var data = buf.subarray(dataStart, dataStart + compSize);
      var blob;
      if (method === 0) {
        blob = new Blob([data]);
      } else {
        var raw = await inflateRaw(data);
        blob = new Blob([raw]);
      }
      entries.push({ path: name, blob: blob, size: blob.size });
    }
    return entries;
  }

  return {
    MIME: MIME, ENGINES: ENGINES, PROFILES: PROFILES, RUNNABLE: RUNNABLE, isRenPyWebExport: isRenPyWebExport,
    isRealLive: isRealLive, isVnds: isVnds, isOnsRu: isOnsRu, isLuca: isLuca, nscriptRuntime: nscriptRuntime, wasmRuntimeFor: wasmRuntimeFor, findWasmEntry: findWasmEntry,
    mimeOf: mimeOf, extOf: extOf, engineInfo: engineInfo, engineName: engineName, engineProfile: engineProfile,
    detectEngine: detectEngine, findEntry: findEntry, findFlashEntry: findFlashEntry, entryFor: entryFor,
    isRunnable: isRunnable,
    encodePath: encodePath, cleanTitle: cleanTitle, titleFrom: titleFrom, isJunkPath: isJunkPath, unzip: unzip
  };
});
