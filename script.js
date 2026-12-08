(() => {
    "use strict";
    const canvas = document.querySelector("#game");
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    const gameState = { screen: "title", time: 0, shake: 0, completed: false, ratio: 0, banner: 0 };
    const levels = [
      { name: "Octave", label: "1 : 2", targetRatio: 0.5, corniceRate: 7.2, separated: false, compound: false },
      { name: "Perfect Fifth", label: "2 : 3", targetRatio: 2 / 3, corniceRate: 9, separated: false, compound: false },
      { name: "Perfect Fourth", label: "3 : 4", targetRatio: 3 / 4, corniceRate: 10, separated: true, compound: false },
      { name: "Faster Shear", label: "1 : 2", targetRatio: 0.5, corniceRate: 19, separated: false, compound: false },
      { name: "Compound Harmony", label: "1 : 2 : 1", targetRatio: 1 / 3, corniceRate: 12, separated: true, compound: true }
    ];
    let levelIndex = 0;
    const platforms = [
      { x: 0, y: 460, w: 340, h: 140 },
      { x: 620, y: 460, w: 340, h: 140 }
    ];
    const monochord = { startX: 340, endX: 620, y: 380, phase: 0, targetRatio: 0.5 };
    const bridge = { x: 433.3, width: 30, railY: 400, isLocked: false };
    const bridge2 = { x: 550, width: 24 };
    const player = { x: 90, y: 418, vx: 0, vy: 0, w: 27, h: 42, isGrounded: true, facing: 1, jumpHeld: false };
    const blocks = [
      { x: 230, y: 432, vx: 0, vy: 0, size: 28, polarity: "N", slot: null },
      { x: 690, y: 432, vx: 0, vy: 0, size: 28, polarity: "S", slot: null }
    ];
    const slots = { left: null, right: null };
    let carriedBlock = null;
    const cornice = { x: 410, y: 68, w: 142, h: 34, stress: 0, detached: false, vy: 0, cooldown: 0, dustTimer: 0 };
    const warningDust = [];
    const snowBurst = [];
    const beacon = { x: 862, y: 400, active: true };
    let audioContext = null, leftOscillator = null, rightOscillator = null;
    let leftGain = null, rightGain = null, previousLock = false, previousStress = 0;
    const keys = new Set();
    const snow = Array.from({ length: 80 }, (_, i) => ({
      x: (i * 127.3) % W, y: (i * 71.9) % H, r: 0.7 + (i % 4) * 0.35,
      speed: 22 + (i % 7) * 8, drift: 12 + (i % 5) * 4
    }));
    let accumulator = 0, previous = 0;

    function initializeAudio() {
      if (audioContext) {
        if (audioContext.state === "suspended") audioContext.resume();
        return;
      }
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioContext = new AudioContextClass();
      leftOscillator = audioContext.createOscillator(); rightOscillator = audioContext.createOscillator();
      leftGain = audioContext.createGain(); rightGain = audioContext.createGain();
      leftOscillator.type = "sine"; rightOscillator.type = "sine";
      leftGain.gain.value = 0.012; rightGain.gain.value = 0.008;
      leftOscillator.connect(leftGain).connect(audioContext.destination);
      rightOscillator.connect(rightGain).connect(audioContext.destination);
      leftOscillator.start(); rightOscillator.start();
    }
    function playEffect(kind) {
      if (!audioContext) return;
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      const presets = {
        clink: [880, 1320, .13, "triangle"],
        crack: [72, 38, .55, "sawtooth"],
        buzz: [115, 64, .32, "square"],
        chord: [528, 784, .8, "sine"]
      };
      const [start, end, duration, type] = presets[kind];
      oscillator.type = type; oscillator.frequency.setValueAtTime(start, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), now + duration);
      gain.gain.setValueAtTime(kind === "crack" ? .08 : .055, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + duration);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(now); oscillator.stop(now + duration);
    }
    function loadLevel(index) {
      levelIndex = index;
      const level = levels[levelIndex];
      monochord.targetRatio = level.targetRatio;
      bridge.x = level.compound ? monochord.startX + 70 : monochord.startX + (monochord.endX - monochord.startX) * level.targetRatio / (1 + level.targetRatio);
      bridge.isLocked = false; bridge2.x = monochord.startX + 210;
      slots.left = null; slots.right = null; carriedBlock = null;
      const positions = level.separated ? [90, 820] : [230, 690];
      Object.assign(blocks[0], { x: positions[0], y: 420, vx: 0, vy: 0, polarity: "N", slot: null, carried: false });
      Object.assign(blocks[1], { x: positions[1], y: 420, vx: 0, vy: 0, polarity: "S", slot: null, carried: false });
      Object.assign(player, { x: 90, y: 418, vx: 0, vy: 0, isGrounded: true });
      Object.assign(cornice, { x: 410, y: 68, stress: 0, detached: false, vy: 0, cooldown: 0, dustTimer: 0 });
      warningDust.length = 0; snowBurst.length = 0;
      beacon.active = true; gameState.completed = false; gameState.screen = "playing";
      gameState.banner = 2.2; previousLock = false; previousStress = 0;
    }
    function onKey(event, down) {
      const key = event.key.toLowerCase();
      const wasDown = keys.has(key);
      if ([" ", "arrowleft", "arrowright", "arrowup"].includes(key)) event.preventDefault();
      if (down) keys.add(key); else keys.delete(key);
      if (down) initializeAudio();
      if (down && !wasDown && key === " " && gameState.screen === "title") { gameState.screen = "playing"; return; }
      if (down && !wasDown && (key === "p" || key === "escape")) {
        if (gameState.screen === "playing") gameState.screen = "paused";
        else if (gameState.screen === "paused") gameState.screen = "playing";
      }
      if (down && !wasDown && key === "r") loadLevel(levelIndex);
      if (down && !wasDown && (key === "e" || key === "shift")) interactWithBlock();
      if (down && [" ", "arrowup", "w"].includes(key) && player.isGrounded) {
        player.vy = -13.5; player.isGrounded = false; player.jumpHeld = true;
      }
      if (!down && [" ", "arrowup", "w"].includes(key)) {
        if (player.vy < -4) player.vy *= 0.5;
        player.jumpHeld = false;
      }
    }
    addEventListener("keydown", event => onKey(event, true));
    addEventListener("keyup", event => onKey(event, false));
    addEventListener("blur", () => keys.clear());

    function interactWithBlock() {
      if (carriedBlock) {
        carriedBlock.carried = false;
        carriedBlock.slot = null;
        carriedBlock.x = player.x + (player.facing > 0 ? player.w + 8 : -carriedBlock.size - 8);
        carriedBlock.y = player.y + 8;
        const leftSlotX = bridge.x - 28, rightSlotX = bridge.x + 28;
        const centerX = carriedBlock.x + carriedBlock.size / 2;
        const leftDistance = Math.abs(centerX - leftSlotX), rightDistance = Math.abs(centerX - rightSlotX);
        if (Math.min(leftDistance, rightDistance) < 40 && Math.abs(carriedBlock.y + carriedBlock.size - bridge.railY) < 54) {
          const side = leftDistance <= rightDistance ? "left" : "right";
          const previous = slots[side];
          if (previous) { previous.slot = null; previous.y = bridge.railY - previous.size; }
          slots[side] = carriedBlock;
          carriedBlock.slot = side;
          carriedBlock.vx = 0; carriedBlock.vy = 0;
          carriedBlock.x = bridge.x + (side === "left" ? -1 : 1) * (carriedBlock.size + 2);
          carriedBlock.y = bridge.railY - carriedBlock.size;
          playEffect("clink");
        }
        carriedBlock = null;
        return;
      }
      let nearest = null, nearestDistance = 52;
      for (const block of blocks) {
        if (block.slot) continue;
        const distance = Math.hypot(block.x + block.size / 2 - (player.x + player.w / 2), block.y + block.size / 2 - (player.y + player.h / 2));
        if (distance < nearestDistance) { nearest = block; nearestDistance = distance; }
      }
      if (nearest) { carriedBlock = nearest; nearest.carried = true; nearest.vx = 0; nearest.vy = 0; }
    }

    function updateBlocks() {
      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        if (block.carried) {
          block.x = player.x + (player.facing > 0 ? player.w + 6 : -block.size - 6);
          block.y = player.y + 4;
          continue;
        }
        if (block.slot) continue;
        block.vy = Math.min(12, block.vy + 0.36);
        block.x += block.vx; block.y += block.vy;
        block.vx *= 0.91;
        for (const platform of platforms) {
          if (block.x < platform.x + platform.w && block.x + block.size > platform.x &&
              block.y < platform.y + platform.h && block.y + block.size > platform.y) {
            if (block.y + block.size - block.vy <= platform.y) {
              block.y = platform.y - block.size; block.vy = 0;
            } else if (block.x + block.size / 2 < platform.x + platform.w / 2) {
              block.x = platform.x - block.size; block.vx = -Math.abs(block.vx) * 0.35;
            } else { block.x = platform.x + platform.w; block.vx = Math.abs(block.vx) * 0.35; }
          }
        }
        if (block.y > H + 60) Object.assign(block, { x: 230 + i * 460, y: 420, vx: 0, vy: 0 });
        for (let j = i + 1; j < blocks.length; j++) {
          const other = blocks[j];
          if (other.carried || other.slot) continue;
          const dx = other.x - block.x, dy = other.y - block.y;
          const distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < 120) {
            const force = (block.polarity === other.polarity ? -1 : 1) * (120 - distance) * 0.00075;
            block.vx -= dx / distance * force; block.vy -= dy / distance * force;
            other.vx += dx / distance * force; other.vy += dy / distance * force;
          }
        }
      }
      if (slots.left) { slots.left.x = bridge.x - slots.left.size - 2; slots.left.y = bridge.railY - slots.left.size; }
      if (slots.right) { slots.right.x = bridge.x + 2; slots.right.y = bridge.railY - slots.right.size; }
      const balanced = levels[levelIndex].compound
        ? Math.abs(bridge.x - (monochord.startX + 70)) < 6 && Math.abs(bridge2.x - (monochord.startX + 210)) < 6
        : Math.abs(gameState.ratio - monochord.targetRatio) <= 0.02;
      bridge.isLocked = Boolean(slots.left && slots.right && slots.left.polarity !== slots.right.polarity && balanced);
      if (bridge.isLocked && !previousLock) playEffect("chord");
      previousLock = bridge.isLocked;
    }

    function updateCornice(dt) {
      if (cornice.cooldown > 0) {
        cornice.cooldown -= dt;
        if (cornice.cooldown <= 0) {
          Object.assign(cornice, { y: 68, stress: 0, detached: false, vy: 0 });
          previousStress = 0;
        }
      } else if (!cornice.detached) {
        cornice.stress = Math.min(100, cornice.stress + levels[levelIndex].corniceRate * dt);
        if (cornice.stress >= 70 && previousStress < 70) playEffect("crack");
        previousStress = cornice.stress;
        cornice.dustTimer -= dt;
        if (cornice.stress >= 70 && cornice.dustTimer <= 0) {
          warningDust.push({ x: cornice.x + Math.random() * cornice.w, y: cornice.y + cornice.h, vx: (Math.random() - .5) * 28, vy: 20 + Math.random() * 35, life: 1 });
          cornice.dustTimer = .09;
        }
        if (cornice.stress >= 100) cornice.detached = true;
      } else {
        cornice.vy += 0.2;
        cornice.y += cornice.vy;
        if (cornice.y + cornice.h >= monochord.y) {
          cornice.y = monochord.y - cornice.h;
          if (bridge.isLocked) {
            for (let i = 0; i < 20; i++) snowBurst.push({ x: cornice.x + Math.random() * cornice.w, y: cornice.y + cornice.h, vx: (Math.random() - .5) * 85, vy: -20 - Math.random() * 65, life: 1 });
          } else {
            if (slots.left) { slots.left.slot = null; slots.left.vy = -5; }
            if (slots.right) { slots.right.slot = null; slots.right.vy = -5; }
            slots.left = null; slots.right = null;
            bridge.x = Math.max(monochord.startX + 52, Math.min(monochord.endX - 52, bridge.x + (Math.random() < .5 ? -1 : 1) * 76));
            bridge.isLocked = false; gameState.shake = 22;
          }
          cornice.cooldown = 4;
        }
      }
      for (const particles of [warningDust, snowBurst]) {
        for (let i = particles.length - 1; i >= 0; i--) {
          const particle = particles[i];
          particle.x += particle.vx * dt; particle.y += particle.vy * dt;
          particle.vy += 30 * dt; particle.life -= dt * (particles === snowBurst ? .65 : 1.8);
          if (particle.life <= 0) particles.splice(i, 1);
        }
      }
    }

    function update(dt) {
      gameState.time += dt;
      monochord.phase += dt * (bridge.isLocked ? 13 : 7);
      const direction = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0);
      if (direction) { player.vx += direction * 0.78; player.facing = direction; }
      else player.vx *= 0.82;
      player.vx = Math.max(-6.4, Math.min(6.4, player.vx));
      player.vy = Math.min(14, player.vy + 0.48);
      const oldX = player.x, oldY = player.y;
      player.x += player.vx; player.isGrounded = false;
      for (const p of platforms) {
        if (player.y < p.y + p.h && player.y + player.h > p.y && player.x < p.x + p.w && player.x + player.w > p.x) {
          if (oldX + player.w <= p.x) player.x = p.x - player.w;
          else if (oldX >= p.x + p.w) player.x = p.x + p.w;
          player.vx = 0;
        }
      }
      player.x = Math.max(0, Math.min(W - player.w, player.x));
      const leverNearby = Math.abs(player.x + player.w / 2 - 300) < 70 && player.y + player.h >= 420;
      const touchingBridge = Math.abs(player.x + player.w / 2 - bridge.x) < bridge.width / 2 + 24 && Math.abs(player.y + player.h - monochord.y) < 58;
      if (!bridge.isLocked && (leverNearby || touchingBridge)) {
        const slide = (keys.has("e") || keys.has("arrowright") ? 1 : 0) - (keys.has("q") || keys.has("arrowleft") ? 1 : 0);
        bridge.x = Math.max(monochord.startX + 52, Math.min(monochord.endX - 52, bridge.x + slide * 2.6));
      }
      const leftLength = bridge.x - monochord.startX;
      const ratio = leftLength / (monochord.endX - bridge.x);
      const stringCrossing = player.x + player.w > monochord.startX && player.x < monochord.endX &&
        oldY + player.h <= monochord.y + 7 && player.y + player.h >= monochord.y - 7 && player.vy >= 0;
      if (stringCrossing && Math.abs(player.x + player.w / 2 - bridge.x) > bridge.width / 2) {
        if (bridge.isLocked) {
          player.y = monochord.y - player.h; player.vy = 0; player.isGrounded = true;
        } else {
          player.vy = -16; player.vx = -player.facing * 6.2; player.isGrounded = false; gameState.shake = 13; playEffect("buzz");
        }
      }
      gameState.ratio = ratio;
      updateBlocks();
      updateCornice(dt);
      if (leftOscillator && rightOscillator) {
        const now = audioContext.currentTime;
        leftOscillator.frequency.setTargetAtTime(Math.max(80, 31500 / Math.max(50, leftLength)), now, .08);
        rightOscillator.frequency.setTargetAtTime(Math.max(80, 32000 / Math.max(50, monochord.endX - bridge.x)), now, .08);
      }
      if (gameState.banner > 0) gameState.banner -= dt;
      if (beacon.active && player.x + player.w > beacon.x && player.y + player.h > beacon.y) {
        beacon.active = false;
        if (levelIndex < levels.length - 1) loadLevel(levelIndex + 1);
        else { gameState.completed = true; gameState.screen = "complete"; }
      }
      player.y += player.vy;
      for (const p of platforms) {
        if (player.x < p.x + p.w && player.x + player.w > p.x && player.y < p.y + p.h && player.y + player.h > p.y) {
          if (oldY + player.h <= p.y && player.vy >= 0) {
            player.y = p.y - player.h; player.vy = 0; player.isGrounded = true;
          } else if (oldY >= p.y + p.h && player.vy < 0) {
            player.y = p.y + p.h; player.vy = 0;
          }
        }
      }
      if (player.y > H + 80) Object.assign(player, { x: 90, y: 418, vx: 0, vy: 0, isGrounded: true });
      for (const flake of snow) {
        flake.x += (flake.drift - 25) * dt;
        flake.y += flake.speed * dt;
        if (flake.y > H + 5) { flake.y = -5; flake.x = Math.random() * W; }
        if (flake.x < -5) flake.x = W + 5;
      }
      gameState.shake = Math.max(0, gameState.shake - dt * 20);
    }

    function drawMountains() {
      for (let layer = 0; layer < 3; layer++) {
        const baseY = 350 + layer * 40;
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 38) {
          const ridge = baseY - Math.abs(Math.sin(x * 0.019 + layer * 2.2)) * (90 - layer * 18) - ((x * 17 + layer * 31) % 37);
          ctx.lineTo(x, ridge);
        }
        ctx.lineTo(W, H); ctx.closePath();
        ctx.fillStyle = ["#172541", "#1a2c49", "#203653"][layer]; ctx.fill();
      }
    }
    function drawPlatforms() {
      for (const p of platforms) {
        ctx.fillStyle = "#cce3de"; ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#93bbc0"; ctx.fillRect(p.x, p.y, p.w, 9);
        ctx.strokeStyle = "#718d9e"; ctx.lineWidth = 2; ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
        ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1;
        for (let x = p.x + 24; x < p.x + p.w - 10; x += 58) {
          ctx.beginPath(); ctx.moveTo(x, p.y + 13); ctx.lineTo(x + 17, p.y + 31); ctx.lineTo(x + 8, p.y + 44); ctx.stroke();
        }
      }
    }
    function drawPlayer() {
      ctx.fillStyle = "#f4fbfa"; ctx.fillRect(player.x, player.y, player.w, player.h);
      ctx.fillStyle = "#73d9d1"; ctx.fillRect(player.x + 3, player.y + 7, player.w - 6, 8);
      ctx.fillStyle = "#263b56"; ctx.fillRect(player.x + (player.facing > 0 ? 17 : 5), player.y + 10, 4, 4);
      ctx.fillStyle = "#9bb9c0"; ctx.fillRect(player.x + 3, player.y + player.h - 5, 8, 5);
      ctx.fillRect(player.x + 16, player.y + player.h - 5, 8, 5);
    }
    function drawMonochord() {
      ctx.strokeStyle = "#4d647c"; ctx.lineWidth = 5; ctx.beginPath();
      ctx.moveTo(monochord.startX, bridge.railY); ctx.lineTo(monochord.endX, bridge.railY); ctx.stroke();
      ctx.strokeStyle = "#91a9b5"; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(monochord.startX, monochord.y); ctx.lineTo(monochord.endX, monochord.y); ctx.stroke();
      for (const x of [monochord.startX, monochord.endX]) {
        ctx.fillStyle = "#e0f5f1"; ctx.beginPath(); ctx.arc(x, monochord.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#61778c"; ctx.beginPath(); ctx.arc(x, monochord.y, 2, 0, Math.PI * 2); ctx.fill();
      }
      const drawSegment = (from, to, length, side) => {
        const ratioError = Math.min(1, Math.abs((gameState.ratio || monochord.targetRatio) - monochord.targetRatio) * 1.9);
        const amp = bridge.isLocked ? 2 : 7 + ratioError * 9;
        const cycles = Math.max(2, Math.round(length / 22));
        ctx.beginPath();
        for (let x = from; x <= to; x += 3) {
          const t = (x - from) / Math.max(1, to - from);
          const envelope = Math.sin(t * Math.PI);
          const wobble = bridge.isLocked ? Math.sin(t * cycles * Math.PI * 2 + monochord.phase) : Math.sin(t * cycles * Math.PI * 2 + monochord.phase) + .28 * Math.sin(t * 19 + monochord.phase * 2.3);
          const y = monochord.y + envelope * amp * wobble * side;
          if (x === from) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = bridge.isLocked ? "#ffd166" : "#b8e3e5"; ctx.lineWidth = bridge.isLocked ? 3 : 2; ctx.stroke();
      };
      const nodes = levels[levelIndex].compound ? [bridge.x, bridge2.x] : [bridge.x];
      const points = [monochord.startX, ...nodes, monochord.endX];
      for (let i = 0; i < points.length - 1; i++) drawSegment(points[i], points[i + 1], points[i + 1] - points[i], i % 2 ? -1 : 1);
      if (bridge.isLocked) {
        ctx.strokeStyle = "rgba(255,209,102,.2)"; ctx.lineWidth = 14; ctx.beginPath();
        ctx.moveTo(monochord.startX, monochord.y); ctx.lineTo(monochord.endX, monochord.y); ctx.stroke();
        ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(monochord.startX, monochord.y); ctx.lineTo(monochord.endX, monochord.y); ctx.stroke();
      }
      ctx.fillStyle = bridge.isLocked ? "#ffd166" : "#8fa8b5";
      ctx.fillRect(bridge.x - bridge.width / 2, bridge.railY - 19, bridge.width, 24);
      ctx.fillStyle = "#d9e8e7"; ctx.fillRect(bridge.x - 3, bridge.railY - 16, 6, 18);
      if (levels[levelIndex].compound) {
        ctx.fillStyle = bridge.isLocked ? "#ffd166" : "#8fa8b5";
        ctx.fillRect(bridge2.x - bridge2.width / 2, bridge.railY - 17, bridge2.width, 22);
        ctx.fillStyle = "#d9e8e7"; ctx.fillRect(bridge2.x - 2, bridge.railY - 14, 4, 16);
      }
      ctx.fillStyle = "#bcd2d3"; ctx.fillRect(275, 420, 42, 40);
      ctx.fillStyle = "#ffd166"; ctx.fillRect(293, 412, 6, 8);
      ctx.font = "11px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#d3e2e8";
      ctx.fillText("Q  /  E", 296, 405);
      ctx.textAlign = "left";
    }
    function drawBlocks() {
      for (const block of blocks) {
        const color = block.polarity === "N" ? "#00f0ff" : "#ff3b5c";
        ctx.save();
        ctx.shadowColor = color; ctx.shadowBlur = block.slot ? 16 : 7;
        ctx.fillStyle = "#29374c"; ctx.fillRect(block.x, block.y, block.size, block.size);
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(block.x + 1, block.y + 1, block.size - 2, block.size - 2);
        ctx.shadowBlur = 0; ctx.fillStyle = color; ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(block.polarity, block.x + block.size / 2, block.y + block.size / 2);
        ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(block.x + 5, block.y + 6); ctx.lineTo(block.x + block.size - 5, block.y + 6); ctx.stroke();
        ctx.restore();
      }
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    }
    function drawCornice() {
      const trembling = cornice.stress >= 70 && !cornice.detached ? Math.sin(gameState.time * 48) * 2 : 0;
      ctx.save(); ctx.translate(trembling, 0);
      ctx.beginPath(); ctx.moveTo(cornice.x, cornice.y);
      for (let i = 0; i <= 8; i++) {
        const x = cornice.x + i * cornice.w / 8;
        ctx.lineTo(x, cornice.y + (i % 2 ? 10 : 0));
      }
      ctx.lineTo(cornice.x + cornice.w, cornice.y + cornice.h);
      ctx.lineTo(cornice.x, cornice.y + cornice.h); ctx.closePath();
      ctx.fillStyle = "#d9ecee"; ctx.fill(); ctx.strokeStyle = "#91afbd"; ctx.lineWidth = 2; ctx.stroke();
      if (cornice.stress >= 70 && !cornice.detached) {
        ctx.strokeStyle = "rgba(63,100,126,.85)"; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(cornice.x + 45, cornice.y + 3); ctx.lineTo(cornice.x + 58, cornice.y + 15);
        ctx.lineTo(cornice.x + 53, cornice.y + 25); ctx.moveTo(cornice.x + 58, cornice.y + 15);
        ctx.lineTo(cornice.x + 72, cornice.y + 9); ctx.stroke();
      }
      ctx.restore();
      for (const particle of warningDust) {
        ctx.fillStyle = `rgba(224,241,245,${Math.max(0, particle.life)})`;
        ctx.fillRect(particle.x, particle.y, 3, 3);
      }
      for (const particle of snowBurst) {
        ctx.fillStyle = `rgba(230,246,248,${Math.max(0, particle.life)})`;
        ctx.beginPath(); ctx.arc(particle.x, particle.y, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#d5e5ea"; ctx.fillRect(22, 38, 90, 4);
      ctx.fillStyle = cornice.stress >= 70 ? "#ff8c76" : "#6fabb7";
      ctx.fillRect(22, 38, 90 * cornice.stress / 100, 4);
      ctx.font = "10px system-ui"; ctx.fillStyle = "#a9c1cb"; ctx.fillText("CORNICE STRESS", 22, 32);
    }
    function drawBeacon() {
      ctx.save();
      ctx.fillStyle = "rgba(79,233,222,.13)"; ctx.beginPath(); ctx.moveTo(beacon.x + 8, beacon.y - 88); ctx.lineTo(beacon.x - 42, beacon.y + 2); ctx.lineTo(beacon.x + 52, beacon.y + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#536d84"; ctx.fillRect(beacon.x, beacon.y - 3, 16, 63);
      ctx.fillStyle = "#66fff0"; ctx.shadowColor = "#66fff0"; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.arc(beacon.x + 8, beacon.y - 7, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    function drawHud() {
      const level = levels[levelIndex];
      ctx.save();
      ctx.fillStyle = "rgba(7,15,32,.74)"; ctx.fillRect(339, 12, 282, 64);
      ctx.strokeStyle = "rgba(172,216,225,.22)"; ctx.strokeRect(339.5, 12.5, 281, 63);
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.font = "700 13px system-ui"; ctx.fillStyle = "#e5f3f2";
      ctx.fillText(`LEVEL ${levelIndex + 1}  Â·  ${level.name.toUpperCase()}`, 480, 31);
      ctx.font = "12px system-ui"; ctx.fillStyle = "#a9c5d0";
      ctx.fillText(`TARGET  ${level.label}`, 480, 51);
      ctx.strokeStyle = "#567082"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(394, 63); ctx.lineTo(568, 63); ctx.stroke();
      const needle = levels[levelIndex].compound
        ? (bridge.x - monochord.startX) / (monochord.endX - monochord.startX)
        : (bridge.x - monochord.startX) / (monochord.endX - monochord.startX);
      ctx.strokeStyle = bridge.isLocked ? "#ffd166" : "#54d9d3"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(394 + needle * 172, 57); ctx.lineTo(394 + needle * 172, 69); ctx.stroke();
      ctx.textAlign = "left"; ctx.font = "10px system-ui"; ctx.fillStyle = "#a9c5d0";
      ctx.fillText(bridge.isLocked ? "HARMONIC" : Math.abs(gameState.ratio - level.targetRatio) < .02 ? "IN TUNE" : "DISSONANT", 24, 84);
      ctx.strokeStyle = "#9bb6c3"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(44, 58, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cornice.stress / 100); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.15)"; ctx.beginPath(); ctx.arc(44, 58, 19, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#d5e6ed"; ctx.font = "10px system-ui"; ctx.fillText("SHEAR", 69, 62);
      ctx.fillStyle = "#00f0ff"; ctx.fillText("[N]", 790, 36);
      ctx.fillStyle = "#a9c5d0"; ctx.fillText("+", 817, 36);
      ctx.fillStyle = "#ff3b5c"; ctx.fillText("[S]", 834, 36);
      ctx.fillStyle = "#a9c5d0"; ctx.font = "10px system-ui"; ctx.fillText("PAIR THE RUNES", 790, 53);
      ctx.restore();
      if (gameState.banner > 0) {
        ctx.save(); ctx.globalAlpha = Math.min(1, gameState.banner);
        ctx.textAlign = "center"; ctx.font = "700 19px system-ui"; ctx.fillStyle = "#e8f4f3";
        ctx.fillText(`HARMONIC SITE ${levelIndex + 1}`, W / 2, 112); ctx.restore();
      }
    }
    function drawScreenOverlay() {
      if (gameState.screen === "playing") return;
      ctx.fillStyle = "rgba(5,12,27,.78)"; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      if (gameState.screen === "title") {
        ctx.fillStyle = "#70e5df"; ctx.font = "700 16px system-ui"; ctx.fillText("AN ALPINE HARMONIC JOURNEY", W / 2, 190);
        ctx.fillStyle = "#f1f8f6"; ctx.font = "800 42px system-ui"; ctx.fillText("G1591: GLACIER", W / 2, 246);
        ctx.fillStyle = "#ffd166"; ctx.font = "800 38px system-ui"; ctx.fillText("MONOCHORD", W / 2, 291);
        ctx.fillStyle = "#d0e0e6"; ctx.font = "16px system-ui"; ctx.fillText("Balance the bridge. Pair the runes. Silence the mountain.", W / 2, 333);
        ctx.fillStyle = "#ffffff"; ctx.font = "700 17px system-ui"; ctx.fillText("PRESS SPACE TO BEGIN", W / 2, 390);
        ctx.fillStyle = "#abc2cd"; ctx.font = "13px system-ui"; ctx.fillText("A / D or â† / â†’ move     Â·     W / â†‘ / Space jump", W / 2, 431);
        ctx.fillText("E / Shift carry rune     Â·     Q / E slide bridge at the lever", W / 2, 455);
        ctx.fillText("P pause     Â·     R restart", W / 2, 479);
      } else if (gameState.screen === "paused") {
        ctx.fillStyle = "#f1f8f6"; ctx.font = "800 38px system-ui"; ctx.fillText("PAUSED", W / 2, 275);
        ctx.fillStyle = "#c6d8df"; ctx.font = "15px system-ui"; ctx.fillText("Press P or Escape to continue  Â·  R to restart", W / 2, 312);
      } else {
        ctx.fillStyle = "#ffd166"; ctx.font = "800 36px system-ui"; ctx.fillText("SUMMIT REACHED", W / 2, 260);
        ctx.fillStyle = "#e3eef0"; ctx.font = "16px system-ui"; ctx.fillText("The glacier has heard your song.", W / 2, 296);
        ctx.fillStyle = "#b5cbd4"; ctx.font = "13px system-ui"; ctx.fillText("Press R to play the final harmonic again.", W / 2, 328);
      }
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    }
    function render() {
      ctx.save();
      if (gameState.shake > 0) ctx.translate((Math.random() - .5) * gameState.shake, (Math.random() - .5) * gameState.shake);
      ctx.clearRect(-10, -10, W + 20, H + 20);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#0b132b"); sky.addColorStop(1, "#142641"); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      drawMountains(); drawPlatforms(); drawCornice(); drawMonochord(); drawBlocks(); drawBeacon();
      ctx.fillStyle = "rgba(233,247,255,.7)";
      for (const flake of snow) { ctx.beginPath(); ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); ctx.fill(); }
      drawPlayer();
      drawHud(); drawScreenOverlay();
      ctx.restore();
    }
    function frame(timestamp) {
      if (!previous) previous = timestamp;
      accumulator += Math.min((timestamp - previous) / 1000, 0.1); previous = timestamp;
      const fixedStep = 1 / 60;
      while (accumulator >= fixedStep) {
        if (gameState.screen === "playing") update(fixedStep);
        accumulator -= fixedStep;
      }
      render(); requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })();