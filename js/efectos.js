/* Efectos de temporada para Baruj Cosmetics.
   Un solo canvas, sin dependencias. Se activa desde el panel del super. */
(() => {
  "use strict";

  if (window.__barujEfecto) return;
  const cfgEl = document.getElementById("web-config");
  if (!cfgEl) return;

  let config;
  try {
    config = JSON.parse(cfgEl.textContent || "{}");
  } catch (_) {
    return;
  }
  const efecto = config && config.efecto;
  if (!efecto || !efecto.id) return;

  // Este efecto es decorativo y el sitio lo activa a mano desde el panel;
  // se muestra aunque el sistema tenga activado "reducir movimiento".

  const PRESETS = {
    velitas: {
      base: 70,
      max: 120,
      mix: [{ kind: "light", weight: 1 }],
      colors: ["#f0a500", "#e08a00", "#ffbf47", "#c96f00"],
      size: [2.4, 4.6],
      alpha: [0.7, 1],
      vy: [-0.3, -0.08],
      vx: [-0.06, 0.06],
      sway: 0.35,
      life: [4, 9],
    },
    navidad: {
      base: 150,
      max: 240,
      mix: [
        { kind: "snow", weight: 0.86 },
        { kind: "twinkle", weight: 0.14 },
      ],
      colors: ["#8fb0d6", "#6f95c2", "#a8c4e4", "#5d84b3"],
      colorsTwinkle: ["#f0c96a", "#ffe09a", "#fff3cc"],
      size: [1.9, 4.0],
      alpha: [0.75, 1],
      vy: [0.25, 0.9],
      vx: [-0.25, 0.25],
      sway: 0.6,
      life: [6, 14],
    },
    anonuevo: {
      base: 80,
      max: 150,
      mix: [{ kind: "confetti", weight: 1 }],
      colors: ["#e0b84f", "#f0d27a", "#c9a23a", "#c9d6e8", "#e05252", "#4f9fd6"],
      size: [3.2, 6],
      alpha: [0.8, 1],
      vy: [0.35, 1.1],
      vx: [-0.4, 0.4],
      sway: 0.7,
      life: [6, 12],
      fireworks: true,
    },
    flores: {
      base: 75,
      max: 130,
      mix: [{ kind: "petal", weight: 1 }],
      colors: ["#f7a1b5", "#f26d8d", "#ffd1dc", "#e94f6d", "#ffb3c6"],
      size: [3.4, 6.2],
      alpha: [0.75, 1],
      vy: [0.25, 0.75],
      vx: [-0.3, 0.3],
      sway: 0.8,
      life: [7, 15],
    },
    independencia: {
      base: 110,
      max: 190,
      mix: [{ kind: "confetti", weight: 1 }],
      colors: ["#fcd116", "#003893", "#ce1126", "#fcd116", "#003893"],
      size: [3.2, 6],
      alpha: [0.8, 1],
      vy: [0.4, 1.2],
      vx: [-0.45, 0.45],
      sway: 0.6,
      life: [6, 12],
    },
    amor: {
      base: 70,
      max: 120,
      mix: [
        { kind: "heart", weight: 0.82 },
        { kind: "twinkle", weight: 0.18 },
      ],
      colors: ["#ff5d8f", "#ff8fab", "#ffc2d1", "#e63966", "#ff7aa2"],
      colorsTwinkle: ["#ffd6e0", "#fff0f3", "#ffb3c6"],
      size: [3.2, 5.8],
      alpha: [0.75, 1],
      vy: [0.25, 0.8],
      vx: [-0.3, 0.3],
      sway: 0.8,
      life: [6, 13],
    },
  };

  const preset = PRESETS[efecto.id];
  if (!preset) return;

  const INTENSIDAD = { suave: 0.6, normal: 1, festiva: 1.5 };
  const mult = INTENSIDAD[efecto.intensidad] || 1;
  const movil = window.innerWidth < 900;
  const count = Math.min(
    preset.max,
    Math.max(10, Math.round(preset.base * mult * (movil ? 0.3 : 1)))
  );

  const canvas = document.createElement("canvas");
  canvas.className = "efecto-temporada";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "10",
    willChange: "transform",
    transform: "translateZ(0)",
    backfaceVisibility: "hidden",
  });
  document.body.appendChild(canvas);
  document.body.classList.add("con-efecto");

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }
  window.__barujEfecto = true;

  let W = 0;
  let H = 0;

  const resize = () => {
    const dpr = Math.min(movil ? 1 : 2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  const pickKind = () => {
    let r = Math.random();
    for (const item of preset.mix) {
      if (r <= item.weight) return item.kind;
      r -= item.weight;
    }
    return preset.mix[0].kind;
  };

  const make = (initial) => {
    const kind = pickKind();
    const vy = rand(preset.vy[0], preset.vy[1]);
    const size = rand(preset.size[0], preset.size[1]);
    return {
      kind,
      x: rand(0, W),
      y: initial
        ? rand(-H * 0.15, H)
        : vy < 0
          ? rand(H * 1.05, H * 1.25)
          : rand(-H * 0.3, -10),
      vx: rand(preset.vx[0], preset.vx[1]),
      vy,
      size,
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.03, 0.03),
      phase: rand(0, Math.PI * 2),
      alpha: rand((preset.alpha || [0.55, 1])[0], (preset.alpha || [0.55, 1])[1]),
      color:
        kind === "twinkle"
          ? pick(preset.colorsTwinkle || preset.colors)
          : pick(preset.colors),
      life: rand(preset.life[0], preset.life[1]),
      age: initial ? rand(0, preset.life[0]) : 0,
    };
  };

  const particles = Array.from({ length: count }, () => make(true));

  const sparks = [];
  let nextBurst = 0;

  const burst = () => {
    const cx = rand(W * 0.12, W * 0.88);
    const cy = rand(H * 0.12, H * 0.55);
    const color = pick(["#f5d78e", "#ffe9b0", "#ffffff", "#ffd166", "#ff8c42"]);
    for (let i = 0; i < 34; i++) {
      const a = (Math.PI * 2 * i) / 34 + rand(-0.05, 0.05);
      const sp = rand(1.4, 4.6);
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.8, 1.5),
        age: 0,
        color,
      });
    }
  };

  const drawSnow = (p) => {
    const s = p.size;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(1, s * 0.3);
    ctx.globalAlpha = p.alpha;
    ctx.beginPath();
    if (movil) {
      // En móvil: tres líneas cruzadas, mucho más baratas que las ramas.
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI / 3) * i;
        ctx.moveTo(-Math.cos(a) * s, -Math.sin(a) * s);
        ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
        const bx = Math.cos(a) * s * 0.62;
        const by = Math.sin(a) * s * 0.62;
        for (const giro of [-0.55, 0.55]) {
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + giro) * s * 0.38, by + Math.sin(a + giro) * s * 0.38);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  const drawConfetti = (p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  };

  const drawPetal = (p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const drawHeart = (p) => {
    const s = p.size;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s * 1.1, -s * 0.45, -s * 0.55, -s * 1.15, 0, -s * 0.5);
    ctx.bezierCurveTo(s * 0.55, -s * 1.15, s * 1.1, -s * 0.45, 0, s * 0.35);
    ctx.fill();
    ctx.restore();
  };

  const drawLight = (p) => {
    const t = performance.now() * 0.0015;
    const s = p.size;
    ctx.save();
    ctx.globalAlpha = p.alpha * (0.55 + 0.45 * Math.sin(p.phase + t));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = p.alpha * 0.16;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const drawTwinkle = (p) => {
    const t = performance.now() * 0.0012;
    ctx.save();
    ctx.globalAlpha = p.alpha * (0.35 + 0.65 * Math.abs(Math.sin(p.phase + t)));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const draws = {
    snow: drawSnow,
    confetti: drawConfetti,
    petal: drawPetal,
    heart: drawHeart,
    light: drawLight,
    twinkle: drawTwinkle,
  };

  let last = 0;
  let lastFrame = performance.now();
  let running = true;
  let raf = 0;

  let frames = 0;
  const step = (now) => {
    if (!running) return;
    lastFrame = performance.now();
    // En móvil dibuja a ~30 fps para dejar aire al resto de animaciones.
    if (movil && frames++ % 2 === 0) {
      raf = requestAnimationFrame(step);
      return;
    }
    const dt = last ? Math.min(2.5, (now - last) / 16.667) : 1;
    last = now;
    ctx.clearRect(0, 0, W, H);

    for (const p of particles) {
      p.age += dt / 60;
      p.phase += 0.01 * dt;
      p.x += p.vx * dt + Math.sin(p.phase) * preset.sway * dt * 0.25;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > H + 30 || p.y < -60 || p.x < -40 || p.x > W + 40 || p.age > p.life) {
        Object.assign(p, make(false));
      }
      const draw = draws[p.kind];
      if (draw) draw(p);
    }

    if (preset.fireworks) {
      if (now > nextBurst) {
        burst();
        nextBurst = now + rand(1600, 3200);
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt / 60;
        if (s.age > s.life) {
          sparks.splice(i, 1);
          continue;
        }
        s.vy += 0.055 * dt;
        s.vx *= 0.995;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        ctx.globalAlpha = 1 - s.age / s.life;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    raf = requestAnimationFrame(step);
  };

  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };
  const start = () => {
    if (running) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(step);
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  // En móviles algunos navegadores pausan requestAnimationFrame cuando la
  // página está quieta; un toque o un scroll lo reanuda.
  ["scroll", "touchstart", "pointerdown"].forEach((evento) => {
    window.addEventListener(
      evento,
      () => {
        last = 0;
        if (!running && !document.hidden) start();
      },
      { passive: true }
    );
  });

  window.addEventListener("resize", resize, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", resize, { passive: true });
  }

  setInterval(() => {
    if (running && !document.hidden && performance.now() - lastFrame > 1200) {
      cancelAnimationFrame(raf);
      last = 0;
      raf = requestAnimationFrame(step);
    }
  }, 1000);

  raf = requestAnimationFrame(step);
})();
