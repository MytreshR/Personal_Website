/*
 * Christmas on mytreshravi.xyz — see xmas.css.
 *
 * 1 December to 1 January, every year, by the visitor's own clock.
 * ?season=christmas shows it any day; ?season=off hides it. Outside the season
 * this does nothing and the page is exactly what it was.
 *
 * The snow and the lights are the same engine as sagemeeting-ai.xyz's
 * xmas.js, adapted to a page built as a desktop: snow falls on the wallpaper
 * behind the windows, the lights hang on the taskbar, a tree stands in the
 * corner, and the system says Merry Christmas the way an OS would.
 */
;(function () {
  var params = new URLSearchParams(location.search)
  var forced = params.get('season')
  var now = new Date()
  var inSeason = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() === 1)
  if (forced === 'christmas') inSeason = true
  if (forced === 'off') inSeason = false
  if (!inSeason) return

  document.documentElement.classList.add('is-xmas')
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  var COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f472b6']

  function el(tag, cls, html) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (html) n.innerHTML = html
    return n
  }

  /* ---------- snow inside a container ---------- */

  function snow(host, density) {
    var canvas = el('canvas', 'xm-snow')
    canvas.setAttribute('aria-hidden', 'true')
    host.insertBefore(canvas, host.children[Math.min(host.children.length, 5)] || null)
    var ctx = canvas.getContext('2d')
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    var W = 0
    var H = 0
    var flakes = []
    var sparks = []
    var blizzardUntil = 0
    var running = false
    var raf = 0

    var DOT = (function () {
      var c = document.createElement('canvas')
      c.width = c.height = 32
      var g = c.getContext('2d')
      var grd = g.createRadialGradient(16, 16, 0, 16, 16, 16)
      grd.addColorStop(0, 'rgba(255,255,255,1)')
      grd.addColorStop(0.45, 'rgba(255,255,255,0.75)')
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grd
      g.fillRect(0, 0, 32, 32)
      return c
    })()

    function target() {
      var n = Math.max(30, Math.min(140, Math.round((W * H) / 11000) * density))
      if (W < 640) n = Math.min(n, 50)
      return Date.now() < blizzardUntil ? n * 4 : n
    }
    function flake(top) {
      var depth = Math.random()
      return {
        x: Math.random() * W,
        y: top ? -10 - Math.random() * 40 : Math.random() * H,
        r: 1 + depth * 2.6,
        vy: 0.3 + depth * 0.9,
        sway: Math.random() * 6.28,
        amp: 0.2 + Math.random() * 0.6,
        a: 0.35 + depth * 0.55
      }
    }
    function resize() {
      W = host.clientWidth
      H = host.clientHeight
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      while (flakes.length < target()) flakes.push(flake(false))
    }
    function star(r) {
      ctx.beginPath()
      for (var k = 0; k < 10; k++) {
        var rr = k % 2 ? r * 0.45 : r
        var a = (k * Math.PI) / 5 - Math.PI / 2
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      ctx.closePath()
      ctx.fill()
    }
    function frame() {
      if (!canvas.isConnected) return stop()
      raf = requestAnimationFrame(frame)
      ctx.clearRect(0, 0, W, H)
      var storm = Date.now() < blizzardUntil
      var wind = storm ? 2.4 : Math.sin(Date.now() / 6000) * 0.3
      var want = target()
      for (var i = flakes.length - 1; i >= 0; i--) {
        var f = flakes[i]
        f.sway += 0.012
        f.y += f.vy * (storm ? 2.2 : 1)
        f.x += Math.sin(f.sway) * f.amp + wind * (0.4 + f.vy)
        if (f.y > H + 10 || f.x < -30 || f.x > W + 30) {
          if (flakes.length > want) {
            flakes.splice(i, 1)
            continue
          }
          var n = flake(true)
          if (f.x > W + 30) n.x = -10
          flakes[i] = n
          continue
        }
        ctx.globalAlpha = f.a
        ctx.drawImage(DOT, f.x - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4)
      }
      while (flakes.length < want) flakes.push(flake(true))
      for (var j = sparks.length - 1; j >= 0; j--) {
        var s = sparks[j]
        s.vy += 0.09
        s.x += s.vx
        s.y += s.vy
        s.life -= 0.016
        s.rot += s.vr
        if (s.life <= 0) {
          sparks.splice(j, 1)
          continue
        }
        ctx.globalAlpha = Math.min(1, s.life * 1.4)
        ctx.fillStyle = s.color
        ctx.save()
        ctx.translate(s.x, s.y)
        ctx.rotate(s.rot)
        star(s.size)
        ctx.restore()
      }
      ctx.globalAlpha = 1
    }
    function start() {
      if (running) return
      running = true
      frame()
    }
    function stop() {
      running = false
      cancelAnimationFrame(raf)
    }
    resize()
    start()
    // The desktop is hidden (zero-sized) behind the entry screen until the
    // visitor clicks through, so the canvas follows its host's real size
    // rather than the window's.
    if (window.ResizeObserver) new ResizeObserver(resize).observe(host)
    else window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', function () {
      document.hidden ? stop() : start()
    })
    return {
      burst: function (x, y) {
        var box = host.getBoundingClientRect()
        for (var i = 0; i < 18; i++) {
          var a = Math.random() * 6.28
          var v = 2 + Math.random() * 4.5
          sparks.push({
            x: x - box.left,
            y: y - box.top,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 2.2,
            life: 1,
            size: 3 + Math.random() * 4,
            rot: Math.random() * 3,
            vr: (Math.random() - 0.5) * 0.3,
            color: COLORS[i % COLORS.length]
          })
        }
      },
      blizzard: function (ms) {
        blizzardUntil = Date.now() + ms
      }
    }
  }

  /* ---------- lights ---------- */

  function lights(host) {
    var box = el('div', 'xm-lights')
    box.setAttribute('aria-hidden', 'true')
    host.appendChild(box)
    function draw() {
      var w = box.clientWidth
      if (!w) return
      var n = Math.max(6, Math.round(w / 34))
      var step = w / n
      var d = 'M0 1'
      var out = ''
      for (var i = 0; i < n; i++) {
        var mid = i * step + step / 2
        d += ' Q' + mid.toFixed(1) + ' 11 ' + ((i + 1) * step).toFixed(1) + ' 1'
        var c = COLORS[i % COLORS.length]
        var delay = ((i * 0.37) % 2.2).toFixed(2) + 's'
        out +=
          '<circle class="xm-glow" cx="' + mid.toFixed(1) + '" cy="10" r="7" fill="' + c + '" opacity=".4" style="animation-delay:' + delay + '"/>' +
          '<ellipse class="xm-bulb" cx="' + mid.toFixed(1) + '" cy="9.6" rx="2.6" ry="3.6" fill="' + c + '" style="animation-delay:' + delay + '"/>'
      }
      box.innerHTML =
        '<svg viewBox="0 0 ' + w + ' 16" preserveAspectRatio="none"><path d="' + d +
        '" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1"/>' + out + '</svg>'
    }
    // Drawn to the taskbar's real width - which is zero until the desktop shows
    if (window.ResizeObserver) new ResizeObserver(draw).observe(box)
    else {
      draw()
      window.addEventListener('resize', draw)
    }
  }

  function toast(text) {
    var t = el('div', 'xm-toast')
    t.setAttribute('role', 'status')
    t.textContent = text
    document.body.appendChild(t)
    setTimeout(function () {
      t.remove()
    }, 3300)
  }

  /* ---------- the tree in the corner of the desktop ---------- */

  function treeSvg() {
    var lightsOn = ''
    var spots = [
      [40, 52], [62, 60], [48, 74], [70, 82], [34, 90], [56, 98], [78, 104], [30, 112], [52, 118], [86, 122]
    ]
    for (var i = 0; i < spots.length; i++) {
      lightsOn +=
        '<circle class="xm-bulb" cx="' + spots[i][0] + '" cy="' + spots[i][1] + '" r="3" fill="' + COLORS[i % COLORS.length] +
        '" style="animation-delay:' + ((i * 0.33) % 2.2).toFixed(2) + 's"/>'
    }
    return (
      '<svg viewBox="0 0 120 160" aria-hidden="true">' +
      '<path d="M60 22 L88 62 H76 L98 96 H84 L108 128 H12 L36 96 H22 L44 62 H32 Z" fill="#166534"/>' +
      '<path d="M60 22 L88 62 H76 L98 96 H84 L108 128 H60 Z" fill="#14532d" opacity=".55"/>' +
      '<path d="M36 70 Q60 80 82 66 M30 102 Q60 112 92 98" stroke="#fbbf24" stroke-width="2" fill="none" stroke-dasharray="3 3" opacity=".85"/>' +
      lightsOn +
      '<rect x="52" y="128" width="16" height="12" fill="#78350f"/>' +
      // presents
      '<rect x="14" y="134" width="26" height="20" rx="2" fill="#dc2626"/><rect x="25" y="134" width="4" height="20" fill="#fbbf24"/><rect x="14" y="141" width="26" height="4" fill="#fbbf24"/>' +
      '<rect x="78" y="138" width="22" height="16" rx="2" fill="#2563eb"/><rect x="87" y="138" width="4" height="16" fill="#e5e7eb"/><rect x="78" y="144" width="22" height="4" fill="#e5e7eb"/>' +
      '<rect x="44" y="142" width="30" height="13" rx="2" fill="#16a34a"/><rect x="57" y="142" width="4" height="13" fill="#fde68a"/>' +
      '<path class="xm-star" d="M60 6 l4 8.2 9 1.1-6.6 6.1 1.8 8.9-8.2-4.5-8.2 4.5 1.8-8.9-6.6-6.1 9-1.1Z" fill="#fbbf24"/>' +
      '</svg>'
    )
  }

  /* ---------- the notification, once the desktop is showing ---------- */

  function notification() {
    var note = el(
      'div',
      'xm-note',
      '<span style="font-size:26px;line-height:1">🎄</span><div><b>Merry Christmas!</b>' +
        '<p>Thanks for stopping by. Wishing you a wonderful holiday season and a great new year. — Mytresh</p></div>' +
        '<button type="button" aria-label="Dismiss">×</button>'
    )
    note.setAttribute('role', 'status')
    function close() {
      if (!note.isConnected) return
      note.classList.add('out')
      setTimeout(function () {
        note.remove()
      }, 320)
    }
    note.querySelector('button').addEventListener('click', close)
    document.body.appendChild(note)
    setTimeout(close, 9000)
  }

  /* ---------- put it all up ---------- */

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn)
    else fn()
  }

  ready(function () {
    var splash = document.getElementById('splash')
    var desktop = document.getElementById('desktop')
    var taskbar = document.getElementById('taskbar')

    // The entry screen
    var question = splash && splash.querySelector('.splash-question')
    if (question) question.parentNode.insertBefore(el('div', 'xm-splash-badge', '🎄 Merry Christmas'), question)

    // The taskbar and the start menu
    if (taskbar) lights(taskbar)
    var sub = document.querySelector('#start-menu .sm-sub')
    if (sub) sub.textContent = sub.textContent + ' · HOLIDAY EDITION ❄'

    // A holiday line in the terminal, above its prompt
    var term = document.getElementById('term-content')
    if (term && term.lastElementChild) {
      term.insertBefore(
        el(
          'div',
          '',
          '<div class="t-line"><span class="t-prompt">mytresh@portfolio:~$</span> <span class="t-cmd">cat holiday.txt</span></div>' +
            '<div class="t-line" style="color:#fbbf24;">🎄 Merry Christmas &amp; a Happy New Year — thanks for stopping by!</div>' +
            '<div class="t-line">&nbsp;</div>'
        ),
        term.lastElementChild
      )
    }

    var desktopSnow = null
    var splashSnow = null
    if (!reduceMotion) {
      if (desktop) desktopSnow = snow(desktop, 1)
      if (splash) splashSnow = snow(splash, 0.8)
    }

    function letItSnow() {
      if (desktopSnow) desktopSnow.blizzard(12000)
      if (splashSnow) splashSnow.blizzard(12000)
      toast('Let it snow! ❄')
    }

    // The tree in the corner. Click it.
    if (desktop) {
      var tree = el('button', 'xm-tree', treeSvg() + '<span class="xm-tree-tip">click me ❄</span>')
      tree.type = 'button'
      tree.setAttribute('aria-label', 'Christmas tree — make it snow')
      tree.addEventListener('click', function (e) {
        e.stopPropagation()
        if (desktopSnow) desktopSnow.burst(e.clientX, e.clientY)
        letItSnow()
      })
      desktop.appendChild(tree)
    }

    // Sparkles on any click on the desktop's empty space
    if (desktop && desktopSnow) {
      desktop.addEventListener('pointerdown', function (e) {
        if (e.target.closest && e.target.closest('.win, .dicon, input, textarea, button')) return
        desktopSnow.burst(e.clientX, e.clientY)
      })
    }

    // "letitsnow" typed anywhere, and "snow" / "christmas" in the terminal
    var typed = ''
    document.addEventListener(
      'keydown',
      function (e) {
        var input = e.target && e.target.id === 'term-line-input' ? e.target : null
        if (input && e.key === 'Enter') {
          var cmd = input.value.trim().toLowerCase()
          if (cmd === 'snow' || cmd === 'christmas' || cmd === 'letitsnow') {
            e.preventDefault()
            e.stopImmediatePropagation()
            input.value = ''
            if (term) {
              term.insertAdjacentHTML(
                'beforeend',
                '<div class="t-line"><span class="t-prompt">mytresh@portfolio:~$</span> <span class="t-cmd">' + cmd + '</span></div>' +
                  '<div class="t-line" style="color:#fbbf24;">❄ ❄ ❄  Let it snow!  ❄ ❄ ❄</div>'
              )
              term.scrollTop = term.scrollHeight
            }
            letItSnow()
          }
          return
        }
        if (e.target && e.target.closest && e.target.closest('input, textarea')) return
        if (!e.key || e.key.length !== 1) return
        typed = (typed + e.key.toLowerCase()).slice(-9)
        if (typed === 'letitsnow') {
          typed = ''
          letItSnow()
        }
      },
      true
    )

    // Say Merry Christmas once the desktop is actually showing
    if (desktop) {
      var shown = false
      var show = function () {
        if (shown || desktop.classList.contains('pre-hide')) return
        shown = true
        setTimeout(notification, 1200)
      }
      new MutationObserver(show).observe(desktop, { attributes: true, attributeFilter: ['class'] })
      show()
    }
  })
})()
