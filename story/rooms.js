/* Twenty-One Rooms: scroll-driven rooms, parallax and optional sound.
   Progressive enhancement only: the story text and art live in index.html
   and stay readable if this file never runs. Sound is off until the reader
   turns it on, and is synthesised in the browser (no audio files). */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(reduceQuery && reduceQuery.matches);
  var canObserve = 'IntersectionObserver' in window;
  var supportsIndividualTransforms = window.CSS && CSS.supports && CSS.supports('translate', '0 1px');

  root.classList.add('rooms-js');

  var sections = Array.prototype.slice.call(document.querySelectorAll('main > section.page'));
  if (!sections.length) return;

  /* ---------------------------------------------------------------- rooms */
  var ROMAN = { 'Prologue': 'P', 'Epilogue': 'E', 'Afterword': 'A' };
  var rooms = sections.map(function (sec, i) {
    var head = sec.querySelector('.chapter-head');
    var kicker = head && head.querySelector('.chapter-kicker');
    var title = head && head.querySelector('.chapter-title');
    var label, short;
    if (i === 0) { label = 'Cover'; short = ''; }
    else if (head) {
      var k = kicker ? kicker.textContent.trim() : '';
      short = ROMAN[k] || k.replace(/^Chapter\s+/i, '');
      label = k + ': ' + (title ? title.textContent.trim() : '');
    } else { label = 'The Tally'; short = ''; }
    if (!sec.id) sec.id = i === 0 ? 'cover' : 'room-' + i;
    return { sec: sec, head: head, label: label, short: short, title: title ? title.textContent.trim() : label, unlocked: i === 0, door: null, panels: [] };
  });

  /* Door above each chapter title. */
  rooms.forEach(function (r) {
    if (!r.head) return;
    var d = document.createElement('div');
    d.className = 'room-door';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<div class="frame"></div><div class="leaf"></div><div class="sill"></div><div class="spill"></div>';
    r.head.insertBefore(d, r.head.firstChild);
    r.door = d;
  });

  /* Cover: a wall of twenty-one doors, the last one lit (matches the share card). */
  var cover = sections[0];
  var coverInner = cover.firstElementChild;
  var wall = document.createElement('div');
  wall.className = 'door-wall';
  wall.setAttribute('aria-hidden', 'true');
  var grid = '<div class="grid">';
  for (var n = 0; n < 21; n++) grid += n === 20 ? '<i class="lit"></i>' : '<i></i>';
  wall.innerHTML = grid + '</div>';
  cover.insertBefore(wall, coverInner);
  if (coverInner) coverInner.classList.add('cover-inner');
  var wallGrid = wall.firstChild;

  /* Panels, with a stagger index for their captions, bubbles and sound words. */
  var allPanels = [];
  rooms.forEach(function (r) {
    r.sec.querySelectorAll('.panel').forEach(function (p) {
      p.classList.add('room-panel');
      var i = 0;
      p.querySelectorAll('.bubble, .caption:not(.top), .sfx').forEach(function (el) { el.style.setProperty('--i', i++); });
      r.panels.push(p);
      allPanels.push(p);
    });
  });

  /* ----------------------------------------------------------------- rail */
  var rail = document.createElement('nav');
  rail.className = 'rooms-rail';
  rail.setAttribute('aria-label', 'Chapters');
  var railHead = document.createElement('span');
  railHead.className = 'rail-head'; railHead.setAttribute('aria-hidden', 'true'); railHead.textContent = 'Chapters';
  rail.appendChild(railHead);
  var ol = document.createElement('ol');
  var labelEl = document.createElement('span');
  labelEl.className = 'rail-label';
  labelEl.setAttribute('aria-live', 'polite');
  rooms.forEach(function (r, i) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = '#' + r.sec.id;
    a.title = r.label;
    li.appendChild(a);
    ol.appendChild(li);
    r.link = a;
    a.addEventListener('click', function (e) {
      if (!r.unlocked) { e.preventDefault(); return; }
      e.preventDefault();
      r.sec.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      if (history.replaceState) history.replaceState(null, '', '#' + r.sec.id);
      var focusTarget = r.head ? r.head.querySelector('.chapter-title') : r.sec;
      if (focusTarget) { focusTarget.setAttribute('tabindex', '-1'); focusTarget.focus({ preventScroll: true }); }
    });
  });
  rail.appendChild(ol);
  rail.addEventListener('focusin', function () { root.classList.remove('rooms-tucked'); });
  rail.appendChild(labelEl);
  rail.title = 'Chapters unlock as you read. Keys: ] next chapter, [ previous chapter, M sound.';

  function paintLink(r, here) {
    var a = r.link;
    a.classList.toggle('open', r.unlocked);
    a.classList.toggle('here', here);
    /* Locked doors stay out of the Tab order; ] steps into the next room. */
    if (r.unlocked) { a.removeAttribute('aria-disabled'); a.removeAttribute('tabindex'); }
    else { a.setAttribute('aria-disabled', 'true'); a.setAttribute('tabindex', '-1'); }
    a.setAttribute('aria-label', r.label + (r.unlocked ? '' : ' (locked)'));
    if (here) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
  }

  /* ---------------------------------------------------------------- sound */
  var Sound = (function () {
    var ctx = null, master = null, ambient = null, on = false;

    function init() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);

      /* Room tone: soft brown noise under a low hum that breathes slowly. */
      var len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      var noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      var ng = ctx.createGain(); ng.gain.value = 0.11;
      noise.connect(lp).connect(ng);

      var hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 55;
      var hum2 = ctx.createOscillator(); hum2.type = 'sine'; hum2.frequency.value = 82.4;
      var hg = ctx.createGain(); hg.gain.value = 0.035;
      var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      var lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.02;
      lfo.connect(lfoAmt).connect(hg.gain);
      hum.connect(hg); hum2.connect(hg);

      ambient = ctx.createGain(); ambient.gain.value = 1;
      ng.connect(ambient); hg.connect(ambient); ambient.connect(master);
      noise.start(); hum.start(); hum2.start(); lfo.start();
      return true;
    }

    function env(g, t, peak, attack, decay) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    }

    function noiseBurst(t, dur, freq, peak) {
      var len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var s = ctx.createBufferSource(); s.buffer = b;
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      var g = ctx.createGain(); env(g, t, peak, 0.005, dur);
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05);
    }

    function thump(t, from, to, peak, dur) {
      var o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
      var g = ctx.createGain(); env(g, t, peak, 0.008, dur);
      o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
    }

    var api = {
      get on() { return on; },
      toggle: function () {
        if (!ctx && !init()) return false;
        on = !on;
        if (ctx.state === 'suspended') ctx.resume();
        var t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(on ? 0.7 : 0, t + (on ? 1.2 : 0.4));
        return on;
      },
      /* A door creaks open, then settles. */
      door: function () {
        if (!on) return;
        var t = ctx.currentTime + 0.02;
        var o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(70 + Math.random() * 20, t);
        o.frequency.linearRampToValueAtTime(120 + Math.random() * 40, t + 0.55);
        var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 6;
        var trem = ctx.createGain(); trem.gain.value = 0;
        var lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(22, t); lfo.frequency.linearRampToValueAtTime(34, t + 0.55);
        var lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.5;
        lfo.connect(lfoAmt).connect(trem.gain);
        var g = ctx.createGain(); env(g, t, 0.16, 0.08, 0.5);
        o.connect(bp).connect(trem).connect(g).connect(master);
        o.start(t); lfo.start(t); o.stop(t + 0.7); lfo.stop(t + 0.7);
        thump(t + 0.58, 90, 42, 0.35, 0.3);
        noiseBurst(t + 0.58, 0.12, 600, 0.12);
      },
      /* Sound-effect words land with a hit; gold ones ring. */
      stamp: function (kind) {
        if (!on) return;
        var t = ctx.currentTime + 0.01;
        if (kind === 'chime') {
          [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
            var o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
            var g = ctx.createGain(); env(g, t + i * 0.09, 0.09, 0.02, 2.4);
            o.connect(g).connect(master); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 2.6);
          });
          thump(t, 110, 55, 0.3, 0.4);
        } else if (kind === 'red') {
          thump(t, 70, 32, 0.5, 0.5);
          var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58.27;
          var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
          var g = ctx.createGain(); env(g, t, 0.08, 0.01, 0.7);
          o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.8);
          noiseBurst(t, 0.18, 900, 0.18);
        } else {
          thump(t, 140, 60, 0.32, 0.25);
          noiseBurst(t, 0.08, 1800, 0.1);
        }
      }
    };
    return api;
  })();

  var soundBtn = document.createElement('button');
  soundBtn.type = 'button';
  soundBtn.className = 'rooms-sound';
  soundBtn.setAttribute('aria-pressed', 'false');
  soundBtn.innerHTML =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10L5 10H2z" fill="currentColor"/>' +
    '<path class="wave" d="M11 5.5c1 1.4 1 3.6 0 5M13 3.8c1.9 2.4 1.9 6 0 8.4" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round"/>' +
    '<path class="mute" d="M11 6l4 4M15 6l-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>' +
    '<span>Sound off</span>';
  soundBtn.addEventListener('click', function () {
    var isOn = Sound.toggle();
    soundBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    soundBtn.lastChild.textContent = isOn ? 'Sound on' : 'Sound off';
    soundBtn.setAttribute('aria-label', isOn ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
  });
  soundBtn.setAttribute('aria-label', 'Sound off. Turn sound on');
  soundBtn.title = 'Sound is off by default. Shortcut: M';
  document.body.appendChild(soundBtn);
  document.body.appendChild(rail);

  /* Optional keyboard shortcuts: [ and ] move between unlocked rooms, M toggles sound. */
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.key === 'm' || e.key === 'M') { soundBtn.click(); return; }
    if (e.key === ']' || e.key === '[') {
      var idx = currentIndex + (e.key === ']' ? 1 : -1);
      if (idx < 0 || idx >= rooms.length) return;
      if (e.key === ']' && !rooms[idx].unlocked) unlock(idx);
      rooms[idx].link.click();
    }
  });

  /* --------------------------------------------------------- unlocking */
  function unlock(i, quiet) {
    var r = rooms[i];
    if (r.unlocked) return;
    r.unlocked = true;
    if (r.head) r.head.classList.add('unlocked');
    if (r.door) r.door.classList.add('unlocked');
    if (!quiet) Sound.door();
    paintLink(r, i === currentIndex);
  }

  function reveal(p, quiet) {
    if (p.classList.contains('in')) return;
    p.classList.add('in');
    if (quiet) return;
    var sfx = p.querySelector('.sfx');
    if (sfx) {
      var kind = sfx.classList.contains('red') ? 'red' : (p.classList.contains('gold') && !sfx.classList.contains('white') ? 'chime' : 'hit');
      var delay = (parseInt(sfx.style.getPropertyValue('--i'), 10) || 0) * 140 + 330;
      setTimeout(function () { Sound.stamp(kind); }, reduced ? 0 : delay);
    }
  }

  /* --------------------------------------------------------- scroll loop */
  var currentIndex = 0;
  var vh = window.innerHeight;
  var pk = window.innerWidth < 760 ? 0.5 : 1;
  var ticking = false;
  var visiblePanels = new Set();
  var sky = null, skyFar = null, skyNear = null;

  var lastY = 0;
  function frame() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset;

    /* Read every position first, then write, so the browser lays the page out once per frame. */
    var tops = rooms.map(function (r) { return r.sec.getBoundingClientRect().top; });
    var doorTops = rooms.map(function (r) { return r.door ? r.door.getBoundingClientRect().top : 0; });
    var panelOffs = [];
    if (motion) visiblePanels.forEach(function (p) { var b = p.getBoundingClientRect(); panelOffs.push([p, (b.top + b.height / 2) - vh / 2]); });

    /* The rail and sound button tuck away while you read down, and come back when you scroll up. */
    if (y > lastY + 8 && y > vh * 0.5) root.classList.add('rooms-tucked');
    else if (y < lastY - 8 || y < vh * 0.5) root.classList.remove('rooms-tucked');
    if (Math.abs(y - lastY) > 8) lastY = y;

    /* Which room are we in; unlock each door as its title reaches the reading line. */
    var idx = 0;
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i];
      var top = tops[i];
      if (top <= vh * 0.45) idx = i;
      if (r.door) {
        var dt = doorTops[i];
        if (motion) {
          /* The door swings with the scroll, so it closes again if you scroll back up. */
          var open = dt <= -200 ? 1 : Math.min(1, Math.max(0, (vh * 0.92 - dt) / (vh * 0.4)));
          if (dt < vh * 1.1) r.door.style.setProperty('--open', open.toFixed(3));
        }
        if (dt < vh * 0.62 && !r.unlocked) unlock(i);
      } else if (top < vh * 0.6 && !r.unlocked) {
        unlock(i);
      }
    }
    /* Anything already above the viewport (deep links, reloads) counts as visited. */
    for (var j = 0; j < idx; j++) if (!rooms[j].unlocked) unlock(j, true);

    if (idx !== currentIndex || !labelEl.textContent) {
      var prev = currentIndex;
      currentIndex = idx;
      paintLink(rooms[prev], false);
      paintLink(rooms[idx], true);
      var cur = rooms[idx];
      labelEl.innerHTML = cur.short ? '<b>' + cur.short + '</b> · ' + cur.title : cur.label;
    }

    if (!motion) return;

    /* Parallax: the cover wall and layers inside visible panels (the dust stays still). */
    if (y < vh * 1.2) wallGrid.style.transform = 'translate3d(0,' + (y * 0.35).toFixed(1) + 'px,0) scale(' + (1 + y / vh * 0.08).toFixed(3) + ')';

    panelOffs.forEach(function (po) { po[0].style.setProperty('--py', po[1].toFixed(0)); });
  }

  function requestFrame() {
    if (!ticking) { ticking = true; requestAnimationFrame(frame); }
  }

  /* ---------------------------------------------------------- start up */
  var motion = !reduced && canObserve && supportsIndividualTransforms;

  function startMotion() {
    sky = document.createElement('div');
    sky.className = 'rooms-sky';
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = '<div class="far"></div><div class="near"></div>';
    document.body.insertBefore(sky, document.body.firstChild);
    skyFar = sky.children[0]; skyNear = sky.children[1];
    allPanels.forEach(function (p) { p.style.setProperty('--pk', pk); });

    /* Panels above the fold on load (or above a deep link) appear without delay or sound. */
    allPanels.forEach(function (p) {
      if (p.getBoundingClientRect().top < vh * 0.9) reveal(p, true);
    });

    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { reveal(en.target); revealIO.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

    var parallaxIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visiblePanels.add(en.target); else visiblePanels.delete(en.target);
      });
      requestFrame();
    }, { rootMargin: '10% 0px 10% 0px' });

    allPanels.forEach(function (p) {
      if (!p.classList.contains('in')) revealIO.observe(p);
      parallaxIO.observe(p);
    });

    root.classList.add('fx');
  }

  /* Reaching a room by keyboard (Tab into a link, find-in-page) always shows it. */
  document.addEventListener('focusin', function (e) {
    var p = e.target.closest && e.target.closest('.room-panel');
    if (p) reveal(p, true);
  });

  if (motion) startMotion();

  /* If reduced motion is switched on mid-read, drop the motion layer. */
  if (reduceQuery && reduceQuery.addEventListener) {
    reduceQuery.addEventListener('change', function (e) {
      if (e.matches) {
        reduced = true; motion = false;
        root.classList.remove('fx');
        allPanels.forEach(function (p) { p.classList.add('in'); });
        if (sky) sky.remove();
        wallGrid.style.transform = '';
        requestFrame();
      }
    });
  }

  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', function () {
    vh = window.innerHeight;
    pk = window.innerWidth < 760 ? 0.5 : 1;
    allPanels.forEach(function (p) { p.style.setProperty('--pk', pk); });
    requestFrame();
  }, { passive: true });

  rooms.forEach(function (r, i) { paintLink(r, i === 0); });
  if (!motion) rooms.forEach(function (r) { if (r.head) r.head.classList.add('unlocked'); });
  frame();
})();
