/* Ember Arena — top-down arena shooter for keyboard + mouse. */
(function () {
  "use strict";
  if (!window.PC_ARCADE_IS_PC) return; // PC gate already showing its message

  var W = 1280, H = 720, WALL = 40;
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var BEST_KEY = "ember-arena-best";

  // ---------- Scale canvas to window, keep 16:9 ----------
  var scale = 1;
  function fit() {
    scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + "px";
    canvas.style.height = Math.floor(H * scale) + "px";
  }
  window.addEventListener("resize", fit);
  fit();

  // ---------- Input ----------
  var keys = {}, mouse = { x: W / 2, y: H / 2, down: false };
  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(e.code) >= 0) e.preventDefault();
    if (e.code === "Escape" || e.code === "KeyP") togglePause();
    if (e.code === "Space") roll();
    if (e.code === "Enter" && (state === "menu" || state === "over")) start();
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  canvas.addEventListener("mousemove", function (e) {
    var r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / scale;
    mouse.y = (e.clientY - r.top) / scale;
  });
  canvas.addEventListener("mousedown", function (e) {
    if (e.button === 0) {
      mouse.down = true;
      if (state === "menu" || state === "over") start();
      else if (state === "paused") togglePause();
    }
    if (e.button === 2) roll();
  });
  window.addEventListener("mouseup", function (e) { if (e.button === 0) mouse.down = false; });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  window.addEventListener("blur", function () {
    keys = {}; mouse.down = false;
    if (state === "playing") togglePause();
  });

  // ---------- Helpers ----------
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist2(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }
  function getBest() { try { return +localStorage.getItem(BEST_KEY) || 0; } catch (e) { return 0; } }
  function setBest(v) { try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) {} }

  // ---------- Game state ----------
  var state = "menu";
  var player, bullets, orbs, enemies, spawns, particles, pickups, texts;
  var wave, waveTimer, score, combo, comboTimer, shake, hitstop, best = getBest(), time = 0;

  function start() {
    player = { x: W / 2, y: H / 2, r: 12, hp: 5, maxHp: 5, inv: 0, fireCd: 0,
               rollT: 0, rollCd: 0, rdx: 0, rdy: 0, angle: 0 };
    bullets = []; orbs = []; enemies = []; spawns = []; particles = []; pickups = []; texts = [];
    wave = 0; waveTimer = 1.2; score = 0; combo = 1; comboTimer = 0; shake = 0; hitstop = 0;
    mouse.down = false;
    state = "playing";
  }

  function togglePause() {
    if (state === "playing") state = "paused";
    else if (state === "paused") state = "playing";
  }

  function roll() {
    if (state !== "playing" || player.rollCd > 0) return;
    var dx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    var dy = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
    if (!dx && !dy) { dx = Math.cos(player.angle); dy = Math.sin(player.angle); }
    var l = Math.hypot(dx, dy);
    player.rdx = dx / l; player.rdy = dy / l;
    player.rollT = 0.26; player.rollCd = 0.85;
    burst(player.x, player.y, "#f0a243", 8, 120);
  }

  // ---------- Enemies ----------
  var TYPES = {
    chaser:  { r: 11, hp: 2,  speed: 150, color: "#e2593a", pts: 10 },
    shooter: { r: 12, hp: 3,  speed: 110, color: "#3fa7d1", pts: 25 },
    brute:   { r: 22, hp: 14, speed: 62,  color: "#9b3fd1", pts: 60 }
  };

  function nextWave() {
    wave++;
    var n = 4 + wave * 2;
    for (var i = 0; i < n; i++) {
      var pick = Math.random(), type = "chaser";
      if (wave >= 2 && pick < 0.18 + wave * 0.02) type = "shooter";
      if (wave >= 4 && pick > 0.9 - wave * 0.01) type = "brute";
      var x, y, tries = 0;
      do {
        x = rand(WALL + 30, W - WALL - 30); y = rand(WALL + 30, H - WALL - 30); tries++;
      } while (dist2({ x: x, y: y }, player) < 260 * 260 && tries < 30);
      spawns.push({ x: x, y: y, type: type, t: 0.9 + i * 0.12 });
    }
    texts.push({ x: W / 2, y: H / 2 - 120, s: "WAVE " + wave, t: 1.6, big: true });
  }

  function spawnEnemy(s) {
    var T = TYPES[s.type];
    var hpScale = 1 + Math.floor(wave / 5) * 0.5;
    enemies.push({ x: s.x, y: s.y, type: s.type, r: T.r, hp: Math.ceil(T.hp * hpScale),
                   speed: T.speed * (1 + wave * 0.02), color: T.color, pts: T.pts,
                   flash: 0, cd: rand(1.2, 2.4), kx: 0, ky: 0 });
    burst(s.x, s.y, T.color, 10, 160);
  }

  // ---------- Effects ----------
  function burst(x, y, color, n, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = rand(spd * 0.3, spd);
      particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                       life: rand(0.25, 0.6), max: 0.6, color: color, r: rand(1.5, 3.5) });
    }
  }

  function hurtPlayer() {
    if (player.inv > 0 || player.rollT > 0) return;
    player.hp--; player.inv = 1.0; shake = 14; hitstop = 0.08; combo = 1; comboTimer = 0;
    burst(player.x, player.y, "#ffffff", 18, 260);
    if (player.hp <= 0) {
      state = "over";
      if (score > best) { best = score; setBest(best); }
    }
  }

  // ---------- Update ----------
  function update(dt) {
    time += dt;
    if (state !== "playing") return;
    if (hitstop > 0) { hitstop -= dt; return; }

    var p = player;
    p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    p.inv = Math.max(0, p.inv - dt);
    p.rollCd = Math.max(0, p.rollCd - dt);
    p.fireCd -= dt;

    // Movement
    if (p.rollT > 0) {
      p.rollT -= dt;
      p.x += p.rdx * 640 * dt; p.y += p.rdy * 640 * dt;
      if (Math.random() < 0.6) particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.25, max: 0.25, color: "#f0a243", r: 6 });
    } else {
      var dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      var dy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      if (dx || dy) { var l = Math.hypot(dx, dy); p.x += dx / l * 270 * dt; p.y += dy / l * 270 * dt; }
    }
    p.x = clamp(p.x, WALL + p.r, W - WALL - p.r);
    p.y = clamp(p.y, WALL + p.r, H - WALL - p.r);

    // Shooting
    if (mouse.down && p.fireCd <= 0 && p.rollT <= 0) {
      p.fireCd = 0.11;
      var a = p.angle + rand(-0.04, 0.04);
      bullets.push({ x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 16,
                     vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, life: 1 });
      shake = Math.max(shake, 1.5);
    }

    // Waves
    if (!enemies.length && !spawns.length) {
      waveTimer -= dt;
      if (waveTimer <= 0) { nextWave(); waveTimer = 1.5; }
    }
    for (var i = spawns.length - 1; i >= 0; i--) {
      spawns[i].t -= dt;
      if (spawns[i].t <= 0) { spawnEnemy(spawns[i]); spawns.splice(i, 1); }
    }

    // Bullets
    for (i = bullets.length - 1; i >= 0; i--) {
      var b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      var dead = b.life <= 0 || b.x < WALL || b.x > W - WALL || b.y < WALL || b.y > H - WALL;
      if (!dead) {
        for (var j = 0; j < enemies.length; j++) {
          var e = enemies[j];
          if (dist2(b, e) < (e.r + 4) * (e.r + 4)) {
            e.hp--; e.flash = 0.08;
            var kb = e.type === "brute" ? 40 : 140;
            e.kx += b.vx / 900 * kb; e.ky += b.vy / 900 * kb;
            burst(b.x, b.y, e.color, 4, 140);
            if (e.hp <= 0) kill(j);
            dead = true; break;
          }
        }
      } else burst(b.x, b.y, "#ffd27a", 2, 60);
      if (dead) bullets.splice(i, 1);
    }

    // Enemies
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      e.flash = Math.max(0, e.flash - dt);
      var ang = Math.atan2(p.y - e.y, p.x - e.x);
      var d = Math.sqrt(dist2(e, p));
      var move = 1;
      if (e.type === "shooter") {
        move = d > 340 ? 1 : d < 260 ? -1 : 0;
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = rand(1.6, 2.4);
          orbs.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 260, vy: Math.sin(ang) * 260, life: 4 });
        }
      }
      e.x += (Math.cos(ang) * e.speed * move + e.kx) * dt;
      e.y += (Math.sin(ang) * e.speed * move + e.ky) * dt;
      e.kx *= 0.86; e.ky *= 0.86;
      // separation
      for (j = i + 1; j < enemies.length; j++) {
        var o = enemies[j], mind = e.r + o.r, dd = dist2(e, o);
        if (dd < mind * mind && dd > 0.01) {
          var dl = Math.sqrt(dd), push = (mind - dl) / 2;
          var ux = (e.x - o.x) / dl, uy = (e.y - o.y) / dl;
          e.x += ux * push; e.y += uy * push; o.x -= ux * push; o.y -= uy * push;
        }
      }
      e.x = clamp(e.x, WALL + e.r, W - WALL - e.r);
      e.y = clamp(e.y, WALL + e.r, H - WALL - e.r);
      if (d < e.r + p.r) hurtPlayer();
      if (state !== "playing") return;
    }

    // Enemy orbs
    for (i = orbs.length - 1; i >= 0; i--) {
      var ob = orbs[i];
      ob.x += ob.vx * dt; ob.y += ob.vy * dt; ob.life -= dt;
      if (dist2(ob, p) < (p.r + 6) * (p.r + 6) && p.rollT <= 0 && p.inv <= 0) {
        orbs.splice(i, 1); hurtPlayer(); if (state !== "playing") return; continue;
      }
      if (ob.life <= 0 || ob.x < WALL || ob.x > W - WALL || ob.y < WALL || ob.y > H - WALL) orbs.splice(i, 1);
    }

    // Pickups
    for (i = pickups.length - 1; i >= 0; i--) {
      var pk = pickups[i];
      pk.t -= dt;
      if (dist2(pk, p) < 24 * 24) {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        texts.push({ x: pk.x, y: pk.y - 10, s: "+1 HP", t: 0.8 });
        pickups.splice(i, 1);
      } else if (pk.t <= 0) pickups.splice(i, 1);
    }

    // Combo decay
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 1; }

    // Particles / texts
    for (i = particles.length - 1; i >= 0; i--) {
      var pa = particles[i];
      pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vx *= 0.9; pa.vy *= 0.9; pa.life -= dt;
      if (pa.life <= 0) particles.splice(i, 1);
    }
    for (i = texts.length - 1; i >= 0; i--) {
      texts[i].t -= dt; if (!texts[i].big) texts[i].y -= 30 * dt;
      if (texts[i].t <= 0) texts.splice(i, 1);
    }
    shake *= 0.85;
  }

  function kill(idx) {
    var e = enemies[idx];
    enemies.splice(idx, 1);
    var pts = e.pts * combo;
    score += pts;
    texts.push({ x: e.x, y: e.y - e.r, s: "+" + pts, t: 0.7 });
    combo = Math.min(combo + 1, 8); comboTimer = 2.2;
    burst(e.x, e.y, e.color, e.type === "brute" ? 34 : 18, 280);
    hitstop = e.type === "brute" ? 0.07 : 0.03;
    shake = Math.max(shake, e.type === "brute" ? 10 : 4);
    if (Math.random() < (e.type === "brute" ? 0.5 : 0.05)) pickups.push({ x: e.x, y: e.y, t: 8 });
  }

  // ---------- Draw ----------
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0a0807"; ctx.fillRect(0, 0, W, H);
    var sx = state === "playing" ? rand(-shake, shake) : 0, sy = state === "playing" ? rand(-shake, shake) : 0;
    ctx.translate(sx, sy);

    // Floor
    ctx.fillStyle = "#14110f"; ctx.fillRect(WALL, WALL, W - WALL * 2, H - WALL * 2);
    ctx.strokeStyle = "#1d1916"; ctx.lineWidth = 1;
    for (var gx = WALL; gx <= W - WALL; gx += 40) { ctx.beginPath(); ctx.moveTo(gx, WALL); ctx.lineTo(gx, H - WALL); ctx.stroke(); }
    for (var gy = WALL; gy <= H - WALL; gy += 40) { ctx.beginPath(); ctx.moveTo(WALL, gy); ctx.lineTo(W - WALL, gy); ctx.stroke(); }
    ctx.strokeStyle = "#3a2f27"; ctx.lineWidth = 3; ctx.strokeRect(WALL, WALL, W - WALL * 2, H - WALL * 2);

    if (state !== "menu" && player) drawWorld();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawHud();
    drawCursor();
  }

  function drawWorld() {
    var i, e;
    // Spawn telegraphs
    for (i = 0; i < spawns.length; i++) {
      var s = spawns[i], r = TYPES[s.type].r + 6;
      ctx.strokeStyle = TYPES[s.type].color; ctx.globalAlpha = 0.35 + 0.35 * Math.sin(time * 18);
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Pickups
    for (i = 0; i < pickups.length; i++) {
      var pk = pickups[i];
      if (pk.t < 2 && Math.floor(time * 8) % 2) continue;
      drawHeart(pk.x, pk.y + Math.sin(time * 4) * 2, 9, "#ff6b7a");
    }

    // Particles
    for (i = 0; i < particles.length; i++) {
      var pa = particles[i];
      ctx.globalAlpha = Math.max(0, pa.life / pa.max); ctx.fillStyle = pa.color;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Enemies
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      ctx.fillStyle = e.flash > 0 ? "#ffffff" : e.color;
      if (e.type === "shooter") {
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(Math.PI / 4 + time);
        ctx.fillRect(-e.r * 0.8, -e.r * 0.8, e.r * 1.6, e.r * 1.6); ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
        if (e.type === "brute") {
          ctx.strokeStyle = "#d9a2ff"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.r - 6, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    // Orbs
    for (i = 0; i < orbs.length; i++) {
      ctx.fillStyle = "#7fd6ff"; ctx.beginPath(); ctx.arc(orbs[i].x, orbs[i].y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(orbs[i].x, orbs[i].y, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    // Bullets
    ctx.strokeStyle = "#ffd27a"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012); ctx.stroke();
    }

    // Player
    var p = player;
    if (!(p.inv > 0 && Math.floor(time * 20) % 2)) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      ctx.fillStyle = "#f0a243";
      ctx.fillRect(6, -3, 14, 6); // barrel
      ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#14110f"; ctx.beginPath(); ctx.arc(4, 0, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Floating texts
    for (i = 0; i < texts.length; i++) {
      var t = texts[i];
      ctx.globalAlpha = Math.min(1, t.t * 2);
      ctx.fillStyle = t.big ? "#f0a243" : "#ffe9c2";
      ctx.font = t.big ? "bold 56px Segoe UI, system-ui, sans-serif" : "bold 16px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.fillText(t.s, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawHeart(x, y, s, color) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.6, y - s * 1.1, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.6, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
    ctx.fill();
  }

  function panel(title, lines) {
    ctx.fillStyle = "rgba(10,8,7,0.82)"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f0a243"; ctx.font = "bold 64px Segoe UI, system-ui, sans-serif";
    ctx.fillText(title, W / 2, H / 2 - 90);
    ctx.font = "20px Segoe UI, system-ui, sans-serif";
    for (var i = 0; i < lines.length; i++) {
      ctx.fillStyle = i === lines.length - 1 ? "#ffffff" : "#b8a99a";
      ctx.fillText(lines[i], W / 2, H / 2 - 30 + i * 34);
    }
  }

  function drawHud() {
    if (player && state !== "menu") {
      for (var i = 0; i < player.maxHp; i++) drawHeart(WALL + 14 + i * 26, 22, 9, i < player.hp ? "#ff6b7a" : "#3a2f27");
      ctx.textAlign = "right"; ctx.fillStyle = "#e8ebf1"; ctx.font = "bold 20px Segoe UI, system-ui, sans-serif";
      ctx.fillText(String(score), W - WALL, 28);
      ctx.textAlign = "center"; ctx.fillStyle = "#9aa3b5"; ctx.font = "14px Segoe UI, system-ui, sans-serif";
      ctx.fillText("WAVE " + wave + (combo > 1 ? "   ·   x" + combo + " COMBO" : ""), W / 2, 26);
      // roll cooldown bar
      ctx.fillStyle = "#3a2f27"; ctx.fillRect(WALL, H - 26, 120, 6);
      ctx.fillStyle = player.rollCd > 0 ? "#7a5a36" : "#f0a243";
      ctx.fillRect(WALL, H - 26, 120 * (1 - player.rollCd / 0.85), 6);
      ctx.textAlign = "left"; ctx.fillStyle = "#9aa3b5"; ctx.font = "12px Segoe UI, system-ui, sans-serif";
      ctx.fillText("ROLL", WALL + 128, H - 20);
    }
    if (state === "menu") {
      panel("EMBER ARENA", [
        "WASD — move     Mouse — aim     Left click — shoot",
        "Space / Right click — dodge roll (invulnerable)     Esc — pause",
        "Best score: " + best,
        "Click or press Enter to start"
      ]);
    } else if (state === "paused") {
      panel("PAUSED", ["Esc or click to resume"]);
    } else if (state === "over") {
      panel("YOU FELL", ["Wave " + wave + "   ·   Score " + score,
                         score >= best && score > 0 ? "New best!" : "Best: " + best,
                         "Click or press Enter to try again"]);
    }
  }

  function drawCursor() {
    var x = mouse.x, y = mouse.y;
    ctx.strokeStyle = "#ffe9c2"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y);
    ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15);
    ctx.stroke();
  }

  // ---------- Loop ----------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
