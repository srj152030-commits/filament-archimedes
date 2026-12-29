(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("score");
  const comboEl = document.getElementById("combo");
  const bestEl = document.getElementById("best");
  const livesEl = document.getElementById("lives");
  const muteBtn = document.getElementById("mute-btn");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlaySubtitle = document.getElementById("overlay-subtitle");
  const startBtn = document.getElementById("start-btn");

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const BEST_KEY = "starlight_drifter_best_v1";

  // Web Audio synthesizer for lightweight procedural SFX
  let audioCtx = null;
  let muted = false;

  function playTone(freq, duration, type = "sine", gainVal = 0.08) {
    if (muted) return;
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  // Input state
  const keys = new Set();
  const state = {
    mode: "menu", // "menu" | "playing" | "paused" | "gameover"
    score: 0,
    combo: 1,
    comboTimer: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    lives: 3,
    elapsed: 0,
    hazardTimer: 0,
    crystalTimer: 0,
    shake: 0,
  };

  bestEl.textContent = state.best;

  const player = {
    x: WIDTH / 2,
    y: HEIGHT / 2,
    vx: 0,
    vy: 0,
    radius: 12,
    angle: -Math.PI / 2,
    speed: 320,
    accel: 2200,
    friction: 9.5,
    dashCooldown: 0,
    dashTimer: 0,
    invulnTimer: 0,
    trailTimer: 0,
  };

  // Background ionized dust motes in the vacuum-tube lab
  const stars = Array.from({ length: 75 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    r: Math.random() * 1.6 + 0.5,
    speed: Math.random() * 18 + 6,
    alpha: Math.random() * 0.45 + 0.15,
  }));

  // Decorative vacuum-tube banks along the top & bottom lab walls
  const tubeBanks = Array.from({ length: 10 }, (_, i) => ({
    x: 65 + i * 86,
    phase: i * 0.7,
  }));

  // Rotating Archimedes screw pumps in the laboratory
  const screwPumps = [
    { x: 220, y: 175, length: 110, radius: 18, angle: -0.35, spin: 0, spinSpeed: 4.5, flowForce: 95 },
    { x: 680, y: 385, length: 110, radius: 18, angle: Math.PI - 0.35, spin: 1.2, spinSpeed: 4.5, flowForce: 95 },
  ];

  let hazards = [];
  let crystals = [];
  let particles = [];
  let waterParcels = [];

  function spawnParticles(x, y, color, count = 12, speed = 160) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed + 30;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        r: Math.random() * 3 + 1.5,
        color,
      });
    }
  }

  function spawnCrystal() {
    const margin = 42;
    crystals.push({
      x: margin + Math.random() * (WIDTH - margin * 2),
      y: margin + Math.random() * (HEIGHT - margin * 2),
      r: 10,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function spawnWaterParcel() {
    const fromLeft = Math.random() < 0.5;
    waterParcels.push({
      x: fromLeft ? -16 : WIDTH + 16,
      y: 60 + Math.random() * (HEIGHT - 120),
      vx: (fromLeft ? 1 : -1) * (45 + Math.random() * 35),
      vy: (Math.random() - 0.5) * 24,
      r: 7 + Math.random() * 6,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  function spawnHazard() {
    const side = Math.floor(Math.random() * 4);
    let x, y;
    const pad = 28;
    if (side === 0) {
      x = Math.random() * WIDTH;
      y = -pad;
    } else if (side === 1) {
      x = WIDTH + pad;
      y = Math.random() * HEIGHT;
    } else if (side === 2) {
      x = Math.random() * WIDTH;
      y = HEIGHT + pad;
    } else {
      x = -pad;
      y = Math.random() * HEIGHT;
    }

    const difficulty = 1 + Math.min(state.elapsed / 35, 1.8);
    const angle = Math.atan2(player.y - y, player.x - x) + (Math.random() - 0.5) * 0.35;
    const speed = (120 + Math.random() * 80) * difficulty;
    const isChaser = Math.random() < 0.22 && state.elapsed > 10;

    hazards.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: isChaser ? 13 : 15 + Math.random() * 8,
      speed,
      isChaser,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 4,
    });
  }

  function resetGame() {
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.lives = 3;
    state.elapsed = 0;
    state.hazardTimer = 0.6;
    state.crystalTimer = 0.4;
    state.shake = 0;

    player.x = WIDTH / 2;
    player.y = HEIGHT / 2;
    player.vx = 0;
    player.vy = 0;
    player.dashCooldown = 0;
    player.dashTimer = 0;
    player.invulnTimer = 1.0;

    hazards = [];
    crystals = [];
    particles = [];
    waterParcels = [];
    spawnCrystal();
    spawnCrystal();
    for (let i = 0; i < 8; i++) spawnWaterParcel();
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = Math.floor(state.score);
    comboEl.textContent = `x${state.combo}`;
    bestEl.textContent = state.best;
    livesEl.textContent = state.lives;
  }

  function showOverlay(title, subtitle, btnText) {
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    startBtn.textContent = btnText;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function startGame() {
    resetGame();
    state.mode = "playing";
    hideOverlay();
    playTone(520, 0.12, "triangle", 0.08);
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      showOverlay("PAUSED", "Take a breather. Press P or Esc to resume.", "RESUME");
    } else if (state.mode === "paused") {
      state.mode = "playing";
      hideOverlay();
    }
  }

  function triggerDash() {
    if (state.mode !== "playing") return;
    if (player.dashCooldown > 0) return;
    player.dashTimer = 0.18;
    player.dashCooldown = 1.25;
    player.invulnTimer = Math.max(player.invulnTimer, 0.22);
    spawnParticles(player.x, player.y, "#38bdf8", 16, 220);
    playTone(680, 0.12, "sawtooth", 0.06);
  }

  function rotateNearestPump(x, y, deltaAngle) {
    let bestPump = null;
    let bestDist = Infinity;
    for (const pump of screwPumps) {
      const d = Math.hypot(x - pump.x, y - pump.y);
      if (d < bestDist) {
        bestDist = d;
        bestPump = pump;
      }
    }
    if (bestPump && bestDist < 150) {
      bestPump.angle += deltaAngle;
      playTone(340, 0.06, "triangle", 0.06);
      return true;
    }
    return false;
  }

  canvas.addEventListener("click", (e) => {
    if (state.mode !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const cy = ((e.clientY - rect.top) / rect.height) * HEIGHT;
    rotateNearestPump(cx, cy, Math.PI / 4);
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
    }
    keys.add(k);

    if (k === " ") triggerDash();
    if (k === "q" && state.mode === "playing") rotateNearestPump(player.x, player.y, -Math.PI / 6);
    if (k === "e" && state.mode === "playing") rotateNearestPump(player.x, player.y, Math.PI / 6);
    if (k === "p" || k === "escape") togglePause();
    if (k === "m") {
      muted = !muted;
      muteBtn.textContent = muted ? "🔇" : "🔊";
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
  });

  startBtn.addEventListener("click", () => {
    if (state.mode === "paused") {
      togglePause();
    } else {
      startGame();
    }
  });

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
  });

  function update(dt) {
    // Always animate background stars
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > HEIGHT) {
        s.y = -2;
        s.x = Math.random() * WIDTH;
      }
    }

    if (state.mode !== "playing") return;

    state.elapsed += dt;
    state.score += dt * 10;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    // Player movement with smooth acceleration, damping, and turning
    let dx = 0;
    let dy = 0;
    if (keys.has("w") || keys.has("arrowup")) dy -= 1;
    if (keys.has("s") || keys.has("arrowdown")) dy += 1;
    if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
    if (keys.has("d") || keys.has("arrowright")) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;

      const targetAngle = Math.atan2(dy, dx);
      let angleDiff = targetAngle - player.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      player.angle += angleDiff * Math.min(1, dt * 16);

      player.vx += dx * player.accel * dt;
      player.vy += dy * player.accel * dt;

      player.trailTimer -= dt;
      if (player.trailTimer <= 0) {
        player.trailTimer = 0.045;
        particles.push({
          x: player.x - Math.cos(player.angle) * 12,
          y: player.y - Math.sin(player.angle) * 12,
          vx: -Math.cos(player.angle) * 40 + (Math.random() - 0.5) * 20,
          vy: -Math.sin(player.angle) * 40 + (Math.random() - 0.5) * 20,
          life: 0.25,
          maxLife: 0.25,
          r: 2.2,
          color: player.dashTimer > 0 ? "#38bdf8" : "#f59e0b",
        });
      }
    } else {
      const damp = Math.exp(-player.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
    }

    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.dashTimer > 0) player.dashTimer -= dt;
    if (player.invulnTimer > 0) player.invulnTimer -= dt;

    const maxSpeed = player.dashTimer > 0 ? player.speed * 2.4 : player.speed;
    const curSpeed = Math.hypot(player.vx, player.vy);
    if (curSpeed > maxSpeed) {
      player.vx = (player.vx / curSpeed) * maxSpeed;
      player.vy = (player.vy / curSpeed) * maxSpeed;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Softly clamp to lab boundaries and zero out velocity on wall contact
    const margin = player.radius + 4;
    if (player.x < margin) {
      player.x = margin;
      player.vx = Math.max(0, player.vx);
    } else if (player.x > WIDTH - margin) {
      player.x = WIDTH - margin;
      player.vx = Math.min(0, player.vx);
    }
    if (player.y < margin) {
      player.y = margin;
      player.vy = Math.max(0, player.vy);
    } else if (player.y > HEIGHT - margin) {
      player.y = HEIGHT - margin;
      player.vy = Math.min(0, player.vy);
    }

    // Update rotating screw pumps & apply gentle Archimedes flow field to nearby player
    for (const pump of screwPumps) {
      pump.spin += pump.spinSpeed * dt;
      const dist = Math.hypot(player.x - pump.x, player.y - pump.y);
      const influenceRadius = 115;
      if (dist < influenceRadius && player.dashTimer <= 0) {
        const strength = (1 - dist / influenceRadius) * pump.flowForce;
        player.vx += Math.cos(pump.angle) * strength * dt;
        player.vy += Math.sin(pump.angle) * strength * dt;
      }
    }

    // Spawners
    state.crystalTimer -= dt;
    if (state.crystalTimer <= 0 && crystals.length < 4) {
      spawnCrystal();
      state.crystalTimer = 2.2;
    }

    state.hazardTimer -= dt;
    if (state.hazardTimer <= 0) {
      spawnHazard();
      const interval = Math.max(0.32, 1.05 - state.elapsed * 0.012);
      state.hazardTimer = interval;
    }

    // Update crystals & collection
    for (let i = crystals.length - 1; i >= 0; i--) {
      const c = crystals[i];
      c.pulse += dt * 4;
      const dist = Math.hypot(player.x - c.x, player.y - c.y);
      if (dist < player.radius + c.r + 4) {
        crystals.splice(i, 1);
        state.score += 50 * state.combo;
        state.combo = Math.min(10, state.combo + 1);
        state.comboTimer = 3.5;
        spawnParticles(c.x, c.y, "#facc15", 14, 180);
        playTone(760 + state.combo * 45, 0.1, "sine", 0.07);
      }
    }

    // Update hazards & collisions
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      if (h.isChaser) {
        const targetAngle = Math.atan2(player.y - h.y, player.x - h.x);
        const curAngle = Math.atan2(h.vy, h.vx);
        let diff = targetAngle - curAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const newAngle = curAngle + diff * Math.min(1, dt * 1.8);
        h.vx = Math.cos(newAngle) * h.speed;
        h.vy = Math.sin(newAngle) * h.speed;
      }

      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.rot += h.rotSpeed * dt;

      if (h.x < -80 || h.x > WIDTH + 80 || h.y < -80 || h.y > HEIGHT + 80) {
        hazards.splice(i, 1);
        continue;
      }

      const dist = Math.hypot(player.x - h.x, player.y - h.y);
      if (dist < player.radius + h.r - 3 && player.invulnTimer <= 0) {
        hazards.splice(i, 1);
        state.lives -= 1;
        state.combo = 1;
        state.shake = 12;
        player.invulnTimer = 1.4;
        spawnParticles(player.x, player.y, "#fb7185", 22, 240);
        playTone(150, 0.24, "sawtooth", 0.1);

        if (state.lives <= 0) {
          state.mode = "gameover";
          if (Math.floor(state.score) > state.best) {
            state.best = Math.floor(state.score);
            localStorage.setItem(BEST_KEY, String(state.best));
          }
          updateHud();
          showOverlay(
            "MISSION FAILED",
            `Final Score: ${Math.floor(state.score)} — Best: ${state.best}`,
            "PLAY AGAIN"
          );
          return;
        }
      }
    }

    // Update moving water parcels & interact with rotating screw pumps
    if (waterParcels.length < 18 && Math.random() < dt * 2.5) {
      spawnWaterParcel();
    }
    for (let i = waterParcels.length - 1; i >= 0; i--) {
      const wp = waterParcels[i];
      wp.wobble += dt * 4;

      // Gentle gravity pulls water parcels downward unless lifted by a screw pump
      wp.vy += 36 * dt;

      for (const pump of screwPumps) {
        const dist = Math.hypot(wp.x - pump.x, wp.y - pump.y);
        if (dist < 130) {
          // Screw rotation lifts and propels water along the pump's axis
          const liftStrength = (1 - dist / 130) * 260 * (pump.spinSpeed / 4.5);
          wp.vx += Math.cos(pump.angle) * liftStrength * dt;
          wp.vy += Math.sin(pump.angle) * liftStrength * dt;
        }
      }

      // Clamp max water parcel speed for smooth fluid motion
      const wSpeed = Math.hypot(wp.vx, wp.vy);
      if (wSpeed > 220) {
        wp.vx = (wp.vx / wSpeed) * 220;
        wp.vy = (wp.vy / wSpeed) * 220;
      }

      wp.x += wp.vx * dt;
      wp.y += (wp.vy + Math.sin(wp.wobble) * 14) * dt;

      if (wp.x < -40 || wp.x > WIDTH + 40 || wp.y < -40 || wp.y > HEIGHT + 40) {
        waterParcels.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    updateHud();
  }

  function draw() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake
      );
    }

    // Laboratory workbench & blueprint grid background
    const bgGrad = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 60, WIDTH / 2, HEIGHT / 2, WIDTH * 0.65);
    bgGrad.addColorStop(0, "#19120e");
    bgGrad.addColorStop(1, "#0b0806");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle brass-tinted blueprint grid
    ctx.strokeStyle = "rgba(217, 119, 6, 0.07)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let gx = 0; gx <= WIDTH; gx += gridSize) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, HEIGHT);
      ctx.stroke();
    }
    for (let gy = 0; gy <= HEIGHT; gy += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(WIDTH, gy);
      ctx.stroke();
    }

    // Glowing vacuum-tube banks along top & bottom lab rails
    for (const bank of tubeBanks) {
      const glow = 0.45 + 0.25 * Math.sin(state.elapsed * 2.5 + bank.phase);
      // Top tube
      ctx.fillStyle = "rgba(41, 30, 24, 0.9)";
      ctx.fillRect(bank.x - 10, 0, 20, 18);
      ctx.fillStyle = `rgba(245, 158, 11, ${glow})`;
      ctx.fillRect(bank.x - 5, 4, 10, 10);
      // Bottom tube
      ctx.fillStyle = "rgba(41, 30, 24, 0.9)";
      ctx.fillRect(bank.x - 10, HEIGHT - 18, 20, 18);
      ctx.fillStyle = `rgba(245, 158, 11, ${glow})`;
      ctx.fillRect(bank.x - 5, HEIGHT - 14, 10, 10);
    }

    // Ionized dust motes
    for (const s of stars) {
      ctx.fillStyle = `rgba(251, 191, 36, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rotating Archimedes screw pumps
    for (const pump of screwPumps) {
      ctx.save();
      ctx.translate(pump.x, pump.y);
      ctx.rotate(pump.angle);

      const halfL = pump.length / 2;
      const r = pump.radius;

      // Subtle vacuum flow aura
      ctx.fillStyle = "rgba(56, 189, 248, 0.06)";
      ctx.beginPath();
      ctx.ellipse(0, 0, halfL + 26, r + 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glass cylinder body
      ctx.fillStyle = "rgba(28, 21, 18, 0.78)";
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 2;
      ctx.fillRect(-halfL, -r, pump.length, r * 2);
      ctx.strokeRect(-halfL, -r, pump.length, r * 2);

      // Rotating helical screw threads
      ctx.save();
      ctx.beginPath();
      ctx.rect(-halfL + 4, -r + 2, pump.length - 8, r * 2 - 4);
      ctx.clip();

      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 3.5;
      const pitch = 22;
      const offset = (pump.spin * 10) % pitch;
      for (let sx = -halfL - pitch + offset; sx < halfL + pitch; sx += pitch) {
        ctx.beginPath();
        ctx.moveTo(sx, -r + 3);
        ctx.lineTo(sx + pitch * 0.65, r - 3);
        ctx.stroke();
      }

      // Central shaft
      ctx.fillStyle = "#78716c";
      ctx.fillRect(-halfL, -3, pump.length, 6);
      ctx.restore();

      // Brass end-caps
      ctx.fillStyle = "#d97706";
      ctx.fillRect(-halfL - 5, -r - 2, 8, r * 2 + 4);
      ctx.fillRect(halfL - 3, -r - 2, 8, r * 2 + 4);

      // Directional flow chevron showing pump direction
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(halfL + 10, -5);
      ctx.lineTo(halfL + 17, 0);
      ctx.lineTo(halfL + 10, 5);
      ctx.stroke();

      ctx.restore();
    }

    // Moving water parcels
    for (const wp of waterParcels) {
      ctx.save();
      ctx.translate(wp.x, wp.y);
      ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
      ctx.strokeStyle = "rgba(125, 211, 252, 0.7)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, wp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Specular highlight
      ctx.fillStyle = "rgba(224, 242, 254, 0.75)";
      ctx.beginPath();
      ctx.arc(-wp.r * 0.3, -wp.r * 0.3, wp.r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Glowing filament bulbs (collectibles)
    for (const c of crystals) {
      const glow = 1 + Math.sin(c.pulse) * 0.14;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(glow, glow);
      ctx.fillStyle = "rgba(251, 191, 36, 0.25)";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#f59e0b";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Inner filament coil
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, 3);
      ctx.lineTo(0, -4);
      ctx.lineTo(4, 3);
      ctx.stroke();
      ctx.restore();
    }

    // Hazards
    for (const h of hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.fillStyle = h.isChaser ? "#f43f5e" : "#94a3b8";
      ctx.strokeStyle = h.isChaser ? "#fda4af" : "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const sides = h.isChaser ? 3 : 6;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const px = Math.cos(a) * h.r;
        const py = Math.sin(a) * h.r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Player cathode probe
    const blink = player.invulnTimer > 0 && Math.floor(player.invulnTimer * 16) % 2 === 0;
    if (!blink) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.angle);
      ctx.fillStyle = player.dashTimer > 0 ? "#38bdf8" : "#f59e0b";
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 1.5;
      ctx.shadowColor = player.dashTimer > 0 ? "#38bdf8" : "#f59e0b";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-12, -10);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-12, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Dash cooldown bar
    const dashReady = Math.max(0, 1 - player.dashCooldown / 1.25);
    ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
    ctx.fillRect(16, HEIGHT - 22, 120, 8);
    ctx.fillStyle = dashReady >= 1 ? "#38bdf8" : "#64748b";
    ctx.fillRect(16, HEIGHT - 22, 120 * dashReady, 8);

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
