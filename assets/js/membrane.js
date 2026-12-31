/* ==========================================================================
   Membrane — interactive hero surface
   --------------------------------------------------------------------------
   A 50 x 30 grid of vertices joined by spring physics, drawn on a 2D canvas
   at device-pixel resolution. Cursor proximity pushes vertices outward and
   sends waves through their neighbours; pressing (mousedown) doubles the
   reach and force. GSAP is used only for the canvas fade-in and the staggered
   entrance of the content layer — the simulation itself is plain rAF.

   Vanilla port of the React (useEffect + useRef) reference implementation.
   ========================================================================== */
(function () {
  'use strict';

  var section = document.getElementById('membrane');
  var canvas = document.getElementById('membrane-canvas');
  if (!section || !canvas) return;

  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  /* ---- grid + physics constants ---------------------------------------- */

  var COLS = 50;
  var ROWS = 30;

  var SPRING = 0.025;   // spring stiffness back to rest
  var DAMPING = 0.93;   // velocity decay per frame
  var SPREAD = 0.18;    // wave propagation between neighbours

  var HOVER_RADIUS = 130;
  var HOVER_FORCE = 15;
  var PRESS_RADIUS = 200;
  var PRESS_FORCE = 30;

  /* ---- state ------------------------------------------------------------ */

  var vertices = [];
  var width = 0;
  var height = 0;
  var dpr = 1;

  var mouseX = -9999;
  var mouseY = -9999;
  var mouseInside = false;
  var pressing = false;

  var rafId = null;
  var startTime = performance.now();
  var resizeTimer = null;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- geometry --------------------------------------------------------- */

  function buildGrid() {
    vertices = [];
    var cellW = width / (COLS - 1);
    var cellH = height / (ROWS - 1);
    for (var row = 0; row < ROWS; row++) {
      for (var col = 0; col < COLS; col++) {
        var x = col * cellW;
        var y = row * cellH;
        vertices.push({
          x: x, y: y,            // current position
          restX: x, restY: y,    // rest position on the grid
          vx: 0, vy: 0,          // velocity in X / Y
          offsetZ: 0,            // simulated depth
          velZ: 0,               // velocity in Z
          col: col,
          row: row
        });
      }
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = section.clientWidth || window.innerWidth;
    height = section.clientHeight || window.innerHeight;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    buildGrid();
    if (reduceMotion) draw(); // no loop: paint one static frame
  }

  /* ---- simulation ------------------------------------------------------- */

  function update(time) {
    var i, v;

    for (i = 0; i < vertices.length; i++) {
      v = vertices[i];

      /* breathing: keeps the surface alive with no cursor interaction */
      var breathe = Math.sin(time * 0.6 + v.col * 0.15 + v.row * 0.12) * 2;
      v.velZ += (breathe - v.offsetZ) * 0.002;

      /* cursor interaction */
      if (mouseInside) {
        var dx = v.restX - mouseX;
        var dy = v.restY - mouseY;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var radius = pressing ? PRESS_RADIUS : HOVER_RADIUS;
        if (dist < radius && dist > 0.0001) {
          var force = (1 - dist / radius) * (pressing ? PRESS_FORCE : HOVER_FORCE);
          v.vx += (dx / dist) * force * 0.12;
          v.vy += (dy / dist) * force * 0.12;
          v.velZ += force * 0.4;
        }
      }

      /* spring return to rest */
      v.vx += (v.restX - v.x) * SPRING;
      v.vy += (v.restY - v.y) * SPRING;
      v.velZ -= v.offsetZ * SPRING * 1.5;

      /* damping */
      v.vx *= DAMPING;
      v.vy *= DAMPING;
      v.velZ *= DAMPING;

      v.x += v.vx;
      v.y += v.vy;
      v.offsetZ += v.velZ;
    }

    /* wave propagation: neighbours pull each other along in Z */
    for (i = 0; i < vertices.length; i++) {
      v = vertices[i];
      var col = v.col;
      var row = v.row;

      if (row > 0) v.velZ += (vertices[i - COLS].offsetZ - v.offsetZ) * SPREAD;
      if (row < ROWS - 1) v.velZ += (vertices[i + COLS].offsetZ - v.offsetZ) * SPREAD;
      if (col > 0) v.velZ += (vertices[i - 1].offsetZ - v.offsetZ) * SPREAD;
      if (col < COLS - 1) v.velZ += (vertices[i + 1].offsetZ - v.offsetZ) * SPREAD;
    }
  }

  /* ---- painting --------------------------------------------------------- */

  function draw() {
    ctx.clearRect(0, 0, width, height);

    var cx = width / 2;
    var cy = height / 2;
    var maxDist = Math.sqrt(cx * cx + cy * cy);
    var zoneW = width * 0.35;
    var zoneH = height * 0.35;

    var i, v, row, col, screenY;

    /* mesh lines */
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.018)';

    for (row = 0; row < ROWS; row++) {
      ctx.beginPath();
      for (col = 0; col < COLS; col++) {
        v = vertices[row * COLS + col];
        screenY = v.y - v.offsetZ * 0.3;
        if (col === 0) ctx.moveTo(v.x, screenY);
        else ctx.lineTo(v.x, screenY);
      }
      ctx.stroke();
    }

    for (col = 0; col < COLS; col++) {
      ctx.beginPath();
      for (row = 0; row < ROWS; row++) {
        v = vertices[row * COLS + col];
        screenY = v.y - v.offsetZ * 0.3;
        if (row === 0) ctx.moveTo(v.x, screenY);
        else ctx.lineTo(v.x, screenY);
      }
      ctx.stroke();
    }

    /* vertices */
    for (i = 0; i < vertices.length; i++) {
      v = vertices[i];

      var ddx = v.restX - cx;
      var ddy = v.restY - cy;
      var distFromCenter = Math.sqrt(ddx * ddx + ddy * ddy);

      /* 0 at the edges, 1 at the centre of the viewport */
      var centerFactor = Math.pow(1 - Math.min(1, (distFromCenter / maxDist) * 1.4), 1.5);

      /* how far this vertex has been pushed, in pixels */
      var moved = Math.sqrt(
        (v.x - v.restX) * (v.x - v.restX) +
        (v.y - v.restY) * (v.y - v.restY) +
        v.offsetZ * v.offsetZ
      );

      /* cool grey at the edges -> warm ivory in the middle */
      var r = 130 + (245 - 130) * centerFactor;
      var g = 130 + (235 - 130) * centerFactor;
      var b = 140 + (210 - 140) * centerFactor;

      /* displaced vertices heat up toward bright warm white */
      if (moved > 3) {
        var heat = Math.min(1, (moved - 3) / 12);
        r += (255 - r) * heat;
        g += (252 - g) * heat;
        b += (245 - b) * heat;
      }

      var size = 1 + centerFactor * 1 + (moved > 0.5 ? moved * 0.05 : 0);

      var baseAlpha = 0.06 + centerFactor * 0.18;
      var activeAlpha = moved > 0.5 ? Math.min(0.9, moved * 0.05) : 0;
      var alpha = Math.max(baseAlpha, activeAlpha);

      /* keep the content zone readable while the cursor is over the section */
      if (mouseInside) {
        var ex = (v.restX - cx) / zoneW;
        var ey = (v.restY - cy) / zoneH;
        var ellipseDist = ex * ex + ey * ey;
        if (ellipseDist < 1) {
          var dim = (1 - ellipseDist) * 0.7;
          alpha *= 1 - dim;
        }
      }

      if (alpha <= 0.001) continue;

      screenY = v.y - v.offsetZ * 0.3;

      /* glow */
      if (moved > 1.5 || centerFactor > 0.4) {
        ctx.beginPath();
        ctx.arc(v.x, screenY, size + 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (alpha * 0.1).toFixed(3) + ')';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(v.x, screenY, size, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + alpha.toFixed(3) + ')';
      ctx.fill();
    }
  }

  /* ---- loop -------------------------------------------------------------- */

  function frame(now) {
    var time = (now - startTime) / 1000;
    update(time);
    draw();
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    if (rafId !== null || reduceMotion) return;
    startTime = performance.now();
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    if (rafId === null) return;
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }

  /* ---- events ------------------------------------------------------------ */

  function pointerPosition(event) {
    var rect = section.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseInside = true;
  }

  function onMouseLeave() {
    mouseInside = false;
    pressing = false;
    mouseX = -9999;
    mouseY = -9999;
  }

  function onMouseDown(event) {
    pressing = true;
    pointerPosition(event);
  }

  function onMouseUp() {
    pressing = false;
  }

  function onVisibility() {
    if (document.hidden) stop();
    else start();
  }

  var listeners = [
    ['mousemove', pointerPosition],
    ['mouseleave', onMouseLeave],
    ['mousedown', onMouseDown],
    ['mouseup', onMouseUp],
    ['touchstart', function (event) {
      if (event.touches && event.touches[0]) pointerPosition(event.touches[0]);
      pressing = true;
    }, { passive: true }],
    ['touchmove', function (event) {
      if (event.touches && event.touches[0]) pointerPosition(event.touches[0]);
    }, { passive: true }],
    ['touchend', onMouseUp, { passive: true }]
  ];

  listeners.forEach(function (entry) {
    section.addEventListener(entry[0], entry[1], entry[2] || false);
  });

  document.addEventListener('visibilitychange', onVisibility);

  /* ---- entrance animation ------------------------------------------------ */

  function runEntrance() {
    var targets = section.querySelectorAll('[data-reveal]');

    if (!window.gsap || reduceMotion) {
      canvas.style.opacity = '1';
      for (var i = 0; i < targets.length; i++) {
        targets[i].style.opacity = '';
        targets[i].style.transform = '';
        targets[i].style.filter = '';
      }
      return;
    }

    window.gsap.fromTo(canvas,
      { opacity: 0 },
      { opacity: 1, duration: 2, ease: 'power2.inOut' });

    window.gsap.fromTo(targets,
      { opacity: 0, y: 30, scale: 0.94, filter: 'blur(6px)' },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        filter: 'blur(0px)',
        duration: 1,
        ease: 'power4.out',
        stagger: 0.13,
        delay: 0.5
      });
  }

  /* ---- boot -------------------------------------------------------------- */

  resize();
  runEntrance();
  start();

  window.addEventListener('resize', function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 150);
  });

  /* tear everything down when the page is unloaded (mirrors the React cleanup) */
  window.addEventListener('pagehide', function () {
    stop();
    listeners.forEach(function (entry) {
      section.removeEventListener(entry[0], entry[1], entry[2] || false);
    });
    document.removeEventListener('visibilitychange', onVisibility);
  });
})();
