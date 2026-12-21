/* 星灯 · 夏夜的小小停电 —— GALBOX 内置示例作品（原创剧本） */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var stage = $('#stage');
  var dialog = $('#dialog');
  var textEl = $('#text');
  var nameEl = $('#nameTag');
  var choicesEl = $('#choices');
  var endingEl = $('#ending');
  var endTitle = $('#endTitle');
  var endSub = $('#endSub');
  var flashEl = $('#flash');
  var toastEl = $('#toast');
  var controls = $('#controls');
  var SAVE_KEY = 'galbox.xingdeng.save.v1';

  /* ---------------- story ---------------- */
  var START = 'start';
  var NODES = {
    start: { bg: 'dusk', text: '七月的最后一个晚上，小镇毫无预兆地停了电。', next: 'blackout' },
    blackout: { bg: 'dark', text: '蝉声一下子变得很响。远处，只有谁家阳台上的风铃还在响。', next: 'call' },
    call: { name: '小萤', text: '喂——！这边，这边！', next: 'meet' },
    meet: { text: '隔壁的小萤举着手机电筒，从两家之间的矮墙探出头来。屏幕的光把她的脸照得发白，眼睛却亮得吓人。', next: 'xy1' },
    xy1: { name: '小萤', text: '整条街都没电了诶。我猜——变电站又偷懒了。', next: 'me1' },
    me1: { name: '我', text: '……变电站不会偷懒。', next: 'xy2' },
    xy2: {
      name: '小萤', text: '我知道啦。所以——要不要去天台？那里说不定看得见星星。',
      choices: [
        { t: '「走啊，反正闲着也是闲着。」', next: 'c1_yes' },
        { t: '「在楼下等等吧，电也许很快就来。」', next: 'c1_wait' }
      ]
    },
    c1_yes: { name: '小萤', text: '对吧对吧！我就知道你会答应。', next: 'roof1' },
    c1_wait: { name: '小萤', text: '等电来？那多没意思。', next: 'c1_wait2' },
    c1_wait2: { text: '我抬头看了看天。没有月亮，也没有路灯，只有浓得化不开的黑。', next: 'c1_wait3' },
    c1_wait3: { name: '小萤', text: '就当陪我去吹吹风嘛。走啦走啦。', next: 'roof1' },

    roof1: { bg: 'night', text: '她家的天台不大，晾衣绳上挂着几只还没收走的衣架。风从河那边吹过来，带着一点水草的味道。', next: 'roof2' },
    roof2: { text: '然后，我们一起抬起了头。', next: 'roof3' },
    roof3: { text: '——好多星星。', next: 'xy3' },
    xy3: { name: '小萤', text: '平时根本看不到的。原来它们一直都在啊。', next: 'roof4' },
    roof4: { text: '手机电筒的光慢慢暗下去。没有电的小镇，安静得像一张被按下暂停键的旧照片。', next: 'xy4' },
    xy4: { name: '小萤', text: '呐，你说——要是能把星星摘下来一盏，挂在阳台上就好了。', next: 'roof5' },
    roof5: {
      text: '我下意识地摸了摸口袋。里面躺着去年夏天买的那只小纸灯，一直忘了拿出来。',
      choices: [
        { t: '「其实……我带了盏灯。」', next: 'lamp1' },
        { t: '什么也没说，就这样再坐一会儿。', next: 'end_b' }
      ]
    },
    lamp1: { name: '小萤', text: '诶？真的假的，快拿出来看看！', next: 'lamp2' },
    lamp2: { bg: 'warm', text: '我摸出那只旧旧的小纸灯，轻轻一拉。暖黄色的光在黑暗里漾开，像把一小块黄昏捧在了手心。', next: 'xy5' },
    xy5: { name: '小萤', text: '哇……好漂亮。像星星掉下来了一样。', next: 'end_a' },

    end_a: {
      text: '她凑过来，伸出一根手指，小心地戳了戳灯罩。于是那一整晚，天台都亮着一小团橘色的光。',
      ending: {
        title: '星灯',
        sub: '—— Ending A ——\n\n那盏小灯亮了一整夜。\n后来我常常想，所谓夏天，大概就是停电的晚上，还有人愿意陪你把灯点亮。'
      }
    },
    end_b: {
      bg: 'night',
      text: '我最终什么也没说，只是把手放在膝盖上，听风从很远的河面吹过来。',
      ending: {
        title: '夜风',
        sub: '—— Ending B ——\n\n电是凌晨三点才来的。\n但在那之前，我已经看见了那年夏天最好看的夜空。'
      }
    }
  };

  /* ---------------- state ---------------- */
  var curId = null;
  var curBg = null;
  var typing = false;
  var typeTimer = null;
  var autoTimer = null;
  var endingTimer = null;
  var fullText = '';
  var auto = false;
  var skip = false;
  var endingShown = false;
  var visited = [];

  /* ---------------- decorations ---------------- */
  (function buildDecor() {
    var starsEl = $('#stars');
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 78; i++) {
      var s = document.createElement('span');
      s.className = 'star';
      var size = (Math.random() * 1.7 + 1).toFixed(1);
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.top = (Math.random() * 56).toFixed(2) + '%';
      s.style.animationDelay = (Math.random() * 4).toFixed(2) + 's';
      s.style.animationDuration = (2.4 + Math.random() * 3).toFixed(2) + 's';
      frag.appendChild(s);
    }
    starsEl.appendChild(frag);

    var town = $('#town');
    for (var j = 0; j < 9; j++) {
      var w = document.createElement('i');
      w.style.opacity = (0.45 + Math.random() * 0.55).toFixed(2);
      town.appendChild(w);
    }

    var flies = $('#flies');
    for (var k = 0; k < 11; k++) {
      var f = document.createElement('span');
      f.className = 'fly';
      f.style.left = (8 + Math.random() * 80).toFixed(1) + '%';
      f.style.top = (36 + Math.random() * 34).toFixed(1) + '%';
      f.style.animationDelay = (Math.random() * 6).toFixed(2) + 's';
      f.style.animationDuration = (5.5 + Math.random() * 4).toFixed(2) + 's';
      flies.appendChild(f);
    }
  })();

  /* ---------------- helpers ---------------- */
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1500);
  }
  function updateCtrls() {
    var btns = controls.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var act = btns[i].dataset.act;
      if (act === 'auto') btns[i].classList.toggle('on', auto);
      if (act === 'skip') btns[i].classList.toggle('on', skip);
    }
  }
  function setBg(bg, silent) {
    if (!bg) return;
    var changed = curBg && curBg !== bg;
    curBg = bg;
    stage.className = 'scene scene-' + bg;
    if (changed && !silent) {
      flashEl.classList.remove('go');
      void flashEl.offsetWidth;
      flashEl.classList.add('go');
    }
  }
  function hideChoices() {
    choicesEl.classList.remove('show');
    choicesEl.innerHTML = '';
  }
  function clearTimers() {
    clearInterval(typeTimer);
    clearTimeout(autoTimer);
    clearTimeout(endingTimer);
  }

  /* ---------------- GalBox 控制协议（悬浮菜单 → 作品） ---------------- */
  function notifyState() {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'galbox-state', auto: auto, skip: skip }, location.origin);
      }
    } catch (e) { /* ignore */ }
  }
  function openHistory() {
    var list = $('#hbList');
    if (!list) return;
    list.innerHTML = '';
    var items = visited.map(function (id) { return NODES[id]; }).filter(Boolean);
    if (curId && NODES[curId]) items.push(NODES[curId]);
    items.forEach(function (it) {
      var d = document.createElement('div');
      d.className = 'hb-item';
      var b = document.createElement('b');
      b.textContent = it.name || '旁白';
      var sp = document.createElement('span');
      sp.textContent = it.text;
      d.appendChild(b); d.appendChild(sp);
      list.appendChild(d);
    });
    $('#historyBox').classList.remove('hidden');
    list.scrollTop = list.scrollHeight;
  }
  function closeHistory() {
    var box = $('#historyBox');
    if (box) box.classList.add('hidden');
  }
  function toggleAuto() {
    auto = !auto;
    if (auto) skip = false;
    updateCtrls();
    toast(auto ? '自动播放：开' : '自动播放：关');
    if (auto && !typing && !endingShown && curId && !(NODES[curId].choices && NODES[curId].choices.length) && !choicesEl.classList.contains('show')) {
      queueAdvance(500);
    }
    notifyState();
  }
  function toggleSkip() {
    skip = !skip;
    if (skip) auto = false;
    updateCtrls();
    toast(skip ? '快进：开（再点一次关闭）' : '快进：关');
    if (skip && !endingShown) advance();
    notifyState();
  }
  function rewind() {
    if (endingShown) { endingEl.classList.add('hidden'); endingShown = false; }
    if (!visited.length) { toast('已经是最前面了'); return; }
    clearTimers();
    auto = false;
    skip = false;
    updateCtrls();
    hideChoices();
    var prev = visited.pop();
    go(prev, false, true);
    toast('已回到上一句');
    notifyState();
  }

  /* ---------------- dialogue flow ---------------- */
  function queueAdvance(ms) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      if (endingShown) return;
      if (choicesEl.classList.contains('show')) return;
      advance();
    }, ms);
  }

  function finishTyping(n) {
    clearInterval(typeTimer);
    typing = false;
    fullText = n.text;
    textEl.textContent = fullText;
    dialog.classList.remove('typing');
    onLineDone(n);
  }

  function onLineDone(n) {
    typing = false;
    dialog.classList.remove('typing');
    textEl.textContent = fullText;
    if (n.ending) {
      clearTimeout(autoTimer);
      endingTimer = setTimeout(function () { showEnding(n.ending); }, skip ? 300 : 1000);
      return;
    }
    if (n.choices && n.choices.length) {
      clearTimeout(autoTimer);
      renderChoices(n.choices);
      return;
    }
    if (skip) queueAdvance(150);
    else if (auto) queueAdvance(1500);
  }

  function typeText(n) {
    clearInterval(typeTimer);
    clearTimeout(autoTimer);
    fullText = n.text;
    textEl.textContent = '';
    typing = true;
    dialog.classList.add('typing');

    if (skip) {
      finishTyping(n);
      return;
    }
    var i = 0;
    typeTimer = setInterval(function () {
      i++;
      textEl.textContent = fullText.slice(0, i);
      if (i >= fullText.length) {
        clearInterval(typeTimer);
        onLineDone(n);
      }
    }, 27);
  }

  function go(id, keepBg, noPush) {
    var n = NODES[id];
    if (!n) return;
    if (curId && curId !== id && !noPush) visited.push(curId);
    curId = id;
    hideChoices();
    if (n.bg && !keepBg) setBg(n.bg);
    nameEl.textContent = n.name || '';
    typeText(n);
  }

  function advance() {
    if (endingShown) return;
    var n = NODES[curId];
    if (!n) return;
    if (typing) { finishTyping(n); return; }
    if (n.ending) return;
    if (n.choices && n.choices.length) return;
    if (n.next) go(n.next);
  }

  function renderChoices(list) {
    hideChoices();
    list.forEach(function (c, idx) {
      var b = document.createElement('button');
      b.className = 'choice-btn';
      b.type = 'button';
      b.textContent = c.t;
      b.style.animationDelay = (idx * 70) + 'ms';
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        hideChoices();
        go(c.next);
      });
      choicesEl.appendChild(b);
    });
    choicesEl.classList.add('show');
  }

  function showEnding(end) {
    if (endingShown) return;
    endingShown = true;
    auto = false;
    skip = false;
    updateCtrls();
    notifyState();
    displayEnding(end);
  }
  function displayEnding(end) {
    endTitle.textContent = end.title;
    endSub.textContent = end.sub;
    endingEl.classList.remove('hidden');
  }

  function restart() {
    clearTimers();
    endingShown = false;
    auto = false;
    skip = false;
    visited = [];
    closeHistory();
    updateCtrls();
    endingEl.classList.add('hidden');
    hideChoices();
    setBg('dusk', true);
    curBg = null;
    go(START);
    notifyState();
  }

  /* ---------------- save / load ---------------- */
  function doSave() {
    if (endingShown || !curId) { toast('这里没法存档'); return; }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ id: curId, bg: curBg, ts: Date.now() }));
      toast('已存档 · ' + (NODES[curId].name || '旁白'));
    } catch (e) { toast('存档失败（存储不可用）'); }
  }
  function doLoad() {
    var data = null;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { data = null; }
    if (!data || !NODES[data.id]) { toast('还没有存档'); return; }
    clearTimers();
    endingShown = false;
    auto = false;
    skip = false;
    updateCtrls();
    endingEl.classList.add('hidden');
    curBg = null;
    if (data.bg) setBg(data.bg, true);
    go(data.id, true);
    toast('已读档');
  }

  /* ---------------- events ---------------- */
  stage.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#controls, #choices, #ending, #historyBox')) return;
    advance();
  });

  controls.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    e.stopPropagation();
    var act = b.dataset.act;
    if (act === 'auto') {
      toggleAuto();
    } else if (act === 'skip') {
      toggleSkip();
    } else if (act === 'save') {
      doSave();
    } else if (act === 'load') {
      doLoad();
    } else if (act === 'restart') {
      restart();
      toast('已重新开始');
    }
  });

  $('#endRestart').addEventListener('click', function (e) {
    e.stopPropagation();
    restart();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      advance();
    }
  });

  /* ---------------- GalBox 控制协议 ---------------- */
  var hbClose = $('#hbClose');
  if (hbClose) hbClose.addEventListener('click', function (e) { e.stopPropagation(); closeHistory(); });

  window.addEventListener('message', function (ev) {
    if (ev.origin !== location.origin || !ev.data) return;
    if (ev.data.type === 'galbox-settings') { return; }
    if (ev.data.type !== 'galbox-control') return;
    var act = ev.data.action;
    var token = ev.data.token;
    function ack(ok, message) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'galbox-control-ack', action: act, token: token, ok: ok, message: message || '' }, location.origin);
        }
      } catch (e) { /* ignore */ }
    }
    if (act === 'save') { doSave(); ack(true, '已存档'); }
    else if (act === 'load') { doLoad(); ack(true, '已读档'); notifyState(); }
    else if (act === 'rewind') { rewind(); ack(true, ''); }
    else if (act === 'skip') { toggleSkip(); ack(true, ''); }
    else if (act === 'auto') { toggleAuto(); ack(true, ''); }
    else if (act === 'history') { openHistory(); ack(true, ''); }
    else if (act === 'mouse') { ack(false, '内置示例是触屏阅读，不需要鼠标模式'); }
    else if (act === 'gmenu') { restart(); ack(true, '已回到开头'); }
    else { ack(false, '未知操作'); }
  });

  /* ---------------- boot ---------------- */
  go(START);
  notifyState();
})();
