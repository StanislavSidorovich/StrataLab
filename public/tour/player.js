;(function () {
  // window.TOUR_ONLY = { chapter: 4 } (set by /tour/dm/index.html) shows that one chapter alone: no chapter buttons, the address stays as it is
  var T = window.TOUR, ONLY = window.TOUR_ONLY || null
  var S = ONLY ? T.steps.filter(function (s) { return s.chapter === ONLY.chapter }) : T.steps, N = S.length
  var ratio = T.height / T.width // picture height over width, to size text from % of height
  var $ = function (id) { return document.getElementById(id) }
  var imgs = [$('a'), $('b')], front = 0
  var CH = {} // chapter id -> [first step index, step count] within S
  S.forEach(function (s, k) { if (!CH[s.chapter]) CH[s.chapter] = [k, 0]; CH[s.chapter][1]++ })
  var i = 0, playing = true, speed = 1, timer = null, typer = null, shown = -1
  var DWELL = { click: 2.5, choose: 2.5, look: 3, edit: 4.5 }
  S.forEach(function (s) { var im = new Image(); im.src = s.img }) // preload

  function el(cls, css, txt) { var d = document.createElement('div'); d.className = cls; if (css) d.style.cssText = css; if (txt) d.textContent = txt; return d }
  function boxCss(b, pad) { pad = pad || 0; return 'left:' + (b.x - pad) + '%;top:' + (b.y - pad / ratio) + '%;width:' + (b.w + 2 * pad) + '%;height:' + (b.h + 2 * pad / ratio) + '%' }

  function overlay(s) {
    var ov = $('ov'); ov.innerHTML = ''
    clearInterval(typer)
    var b = s.box
    if (!b) return
    var bx = el('box ' + s.kind, boxCss(b, s.kind === 'edit' ? 0.15 : 0))
    if (s.kind === 'choose') { if (s.mark === 'wrong') bx.className += ' bad'; var mk = el('mk', '', s.mark === 'wrong' ? '✗' : s.mark === 'right' ? '✓' : ''); bx.appendChild(mk) }
    ov.appendChild(bx)
    if (s.kind === 'edit' && s.edit) {
      // the change itself: old word struck through in red, new text typed in green, just above the line
      var fs = Math.max(1.4, b.h * ratio * 0.85) // cqw
      var top = b.y - b.h * 1.25
      var pill = el('pill', 'left:' + Math.max(1, b.x - 1) + '%;top:' + Math.max(0.5, top) + '%;font-size:' + fs + 'cqw;opacity:0;transition:opacity .3s')
      var old = document.createElement('s'); old.textContent = s.edit.old
      var neu = document.createElement('b'), cur = document.createElement('i')
      pill.appendChild(old); pill.appendChild(neu); pill.appendChild(cur); ov.appendChild(pill)
      setTimeout(function () { pill.style.opacity = 1 }, 700)
      var k = 0
      setTimeout(function () { typer = setInterval(function () { k++; neu.textContent = s.edit.neu.slice(0, k); if (k >= s.edit.neu.length) clearInterval(typer) }, 95 / speed) }, 1100 / speed)
    }
    if (s.note) {
      var w = 27, nt = el('note', '', s.note), css = ''
      var cx = b.x + b.w / 2
      if (b.w > 52) { // wide box: the note goes under it, or above if there is no room
        var below = b.y + b.h < 72
        css = 'left:' + Math.min(Math.max(1, b.x), 100 - w - 1) + '%;' + (below ? 'top:' + (b.y + b.h + 1.5) + '%' : 'top:' + Math.max(1, b.y - 14) + '%')
      } else if (cx < 50) css = 'left:' + Math.min(b.x + b.w + 1.5, 100 - w - 1) + '%;top:' + Math.min(Math.max(1, b.y), 80) + '%'
      else css = 'left:' + Math.max(1, b.x - w - 1.5) + '%;top:' + Math.min(Math.max(1, b.y), 80) + '%'
      nt.style.cssText = css
      ov.appendChild(nt)
    }
  }

  function setImage(src) {
    var nextEl = imgs[1 - front], curEl = imgs[front]
    if (curEl.getAttribute('src') === src) return
    nextEl.onload = null
    nextEl.src = src
    var go = function () { nextEl.className = 'on'; curEl.className = ''; front = 1 - front }
    if (nextEl.complete) go(); else nextEl.onload = go
  }

  function show(n, instant) {
    i = Math.max(0, Math.min(N - 1, n)); var s = S[i]
    var jumped = shown >= 0 && Math.abs(i - shown) !== 1
    shown = i
    if (instant || jumped) { imgs.forEach(function (m) { m.style.transition = 'none' }); setImage(s.img); void imgs[0].offsetWidth; imgs.forEach(function (m) { m.style.transition = '' }) } else setImage(s.img)
    overlay(s)
    var ch = CH[s.chapter]
    $('count').textContent = 'Step ' + (i - ch[0] + 1) + ' of ' + ch[1] + (ONLY ? '' : ' · ' + chapterTitle(s.chapter))
    $('cap').textContent = s.caption
    $('note').textContent = s.note || ''
    $('fill').style.width = ((i + 1) / N) * 100 + '%'
    if ($('end')) $('end').hidden = i !== N - 1
    if ($('chapters')) Array.prototype.forEach.call($('chapters').children, function (b, k) { b.setAttribute('aria-current', String(T.chapters[k].id === s.chapter)) })
    if (!ONLY && history.replaceState && chapterIn(location.hash) !== s.chapter) history.replaceState(null, '', '#chapter=' + s.chapter)
    schedule()
  }
  // #chapter=4, #c=4 or #4 -> the first step of that chapter (a number that is no chapter is ignored)
  function chapterIn(h) { var m = /^#(?:chapter=|c=)?(\d+)$/.exec(h || ''); return m ? Number(m[1]) : null }
  function chapterStart(h) { var c = chapterIn(h); return c == null ? -1 : S.findIndex(function (s) { return s.chapter === c }) }
  function chapterTitle(id) { return T.chapters.filter(function (c) { return c.id === id })[0].id + ' ' + T.chapters.filter(function (c) { return c.id === id })[0].title }
  function schedule() {
    clearTimeout(timer)
    if (!playing) return
    var s = S[i], d = (s.dwell || DWELL[s.kind] || 2.5) / speed
    timer = setTimeout(function () { if (i < N - 1) show(i + 1); else { playing = false; $('play').textContent = 'Play again' } }, d * 1000)
  }
  function setPlaying(p) { playing = p; $('play').textContent = p ? 'Pause' : 'Play'; if (p && i === N - 1 && !timer) {} schedule() }

  if (!ONLY) T.chapters.forEach(function (c) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = c.id + ' ' + c.title
    b.onclick = function () { var k = S.findIndex(function (s) { return s.chapter === c.id }); show(k, true) }
    $('chapters').appendChild(b)
  })
  $('play').onclick = function () { if (!playing && i === N - 1) { show(0, true); setPlaying(true) } else setPlaying(!playing) }
  $('prev').onclick = function () { show(i - 1) }
  $('next').onclick = function () { show(i + 1) }
  $('replay').onclick = function () { show(0, true); setPlaying(true) }
  $('bar').onclick = function (e) { var r = this.getBoundingClientRect(); show(Math.floor(((e.clientX - r.left) / r.width) * N), true) }
  ;[0.7, 1, 2].forEach(function (v) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = v + '×'; b.setAttribute('aria-pressed', String(v === 1))
    b.onclick = function () { speed = v; Array.prototype.forEach.call($('spd').children, function (x) { x.setAttribute('aria-pressed', String(x === b)) }); show(i, true) }
    $('spd').appendChild(b)
  })
  // full screen: the wrapper (picture, caption, bar, controls), not just the picture, so the notes and controls stay visible
  var P = $('player'), d = document
  var fsEl = function () { return d.fullscreenElement || d.webkitFullscreenElement }
  if (d.fullscreenEnabled || d.webkitFullscreenEnabled) document.documentElement.className += ' fsok'
  function toggleFull() {
    if (fsEl()) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return }
    var rq = P.requestFullscreen || P.webkitRequestFullscreen
    if (rq) { var pr = rq.call(P); if (pr && pr.catch) pr.catch(function () {}) }
  }
  function onFull() { var on = fsEl() === P; P.classList.toggle('fs', on); $('full').textContent = on ? 'Exit full screen' : 'Full screen' }
  d.addEventListener('fullscreenchange', onFull); d.addEventListener('webkitfullscreenchange', onFull)
  $('full').onclick = toggleFull
  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space') { e.preventDefault(); $('play').click() }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); $('prev').click() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); $('next').click() }
    else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggleFull() }
  })
  // a focused button would also press itself when Space is released (Firefox): the key is ours, so swallow that
  document.addEventListener('keyup', function (e) { if (e.code === 'Space') e.preventDefault() })
  show(ONLY ? 0 : Math.max(0, chapterStart(location.hash)), true)
  if (!ONLY) window.addEventListener('hashchange', function () { var k = chapterStart(location.hash); if (k >= 0 && S[k].chapter !== S[i].chapter) show(k, true) })
})()
