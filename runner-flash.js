/* GALBOX · Flash 运行器：用内置 Ruffle (WASM) 播放虚拟文件系统里的 .swf
   页面地址：runner-flash.html?swf=<encodeURIComponent(swf 地址)>
   通过 postMessage 向播放器父页面报告 { type: 'galbox-flash-ready' } / { type: 'galbox-flash-error', message } */
(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var errBox = document.getElementById('flashError');
  var errText = document.getElementById('flashErrorText');
  var swf = new URLSearchParams(location.search).get('swf');
  var reportedReady = false;
  var reportedError = false;

  function post(msg) {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(msg, location.origin);
    } catch (e) { /* ignore */ }
  }
  function reportReady() {
    if (reportedReady || reportedError) return;
    reportedReady = true;
    post({ type: 'galbox-flash-ready' });
  }
  function fail(message) {
    if (reportedError) return;
    reportedError = true;
    errText.textContent = message;
    errBox.classList.remove('hidden');
    post({ type: 'galbox-flash-error', message: message });
  }

  document.getElementById('flashRetry').addEventListener('click', function () {
    location.reload();
  });

  if (!swf) { fail('缺少 .swf 文件地址，请回到游戏库重新打开作品。'); return; }
  if (!window.RufflePlayer || typeof window.RufflePlayer.newest !== 'function') {
    fail('Ruffle 运行时没有加载成功，请检查网络后重试（首次使用需要联网加载约 15 MB 的 WASM）。');
    return;
  }

  var swfUrl;
  try {
    swfUrl = new URL(swf, location.href).href;
  } catch (e) {
    fail('作品地址无效。');
    return;
  }
  var baseUrl = swfUrl.replace(/[^/]*$/, '');
  var ruffleDir = new URL('vendor/ruffle/', location.href).href;

  try {
    window.RufflePlayer = window.RufflePlayer || {};
    window.RufflePlayer.config = {
      publicPath: ruffleDir,
      autoplay: 'auto',
      unmuteOverlay: 'hidden',
      splashScreen: false,
      letterbox: 'on',
      scale: 'showAll',
      quality: 'high',
      allowScriptAccess: false,
      warnOnUnsupportedContent: true,
      showSwfDownload: false,
      openUrlMode: 'confirm',
      backgroundColor: '#000000',
      contextMenu: 'rightClickOnly',
      logLevel: 'error',
      maxExecutionDuration: 30,
      forceScale: true,
      forceAlign: true
    };

    var ruffle = window.RufflePlayer.newest();
    var player = ruffle.createPlayer();
    player.style.width = '100%';
    player.style.height = '100%';
    player.style.display = 'block';
    stage.appendChild(player);

    player.addEventListener('loadedmetadata', reportReady);
    player.addEventListener('loadeddata', reportReady);

    var api = (typeof player.ruffle === 'function' && player.ruffle()) || player;
    var result = api.load({ url: swfUrl, base: baseUrl });
    if (result && typeof result.then === 'function') {
      result.then(function () {
        // 部分版本 load 完成即表示元数据已就绪；若事件未触发，用一次短延时兜底
        setTimeout(reportReady, 800);
      }).catch(function (err) {
        var msg = (err && (err.message || err.reason)) || String(err || '');
        fail('Ruffle 无法读取这个 SWF：' + (msg || '文件可能已损坏，或使用了不受支持的 Flash 特性') + '。');
      });
    } else {
      setTimeout(reportReady, 1200);
    }
  } catch (err) {
    fail('Ruffle 初始化失败：' + ((err && err.message) || err));
  }
})();
