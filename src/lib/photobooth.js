/**
 * Event photobooth themes + photo branding.
 *
 * A theme owns three things:
 *  1. A particle effect (snow, confetti, hearts, lanterns…) drawn on a
 *     transparent canvas over the live AR camera, and composited into the
 *     captured photo.
 *  2. Frame colours for the photo overlay border.
 *  3. A default banner headline + accent colour.
 *
 * Branding (company name, logo, event title, date, "Powered by WonderLab AR")
 * is layered on top of every captured photo so a client's booth output looks
 * like a real branded event shot.
 *
 * Everything here is pure canvas-2D drawing so it works in both the live
 * overlay canvas and the captured-photo composite with no extra deps.
 */

export const THEMES = [
  {
    id: "none",
    name: "Clean",
    emoji: "✨",
    accent: "#6a4cc4",
    frameColors: ["#6a4cc4"],
    banner: { text: "", from: "rgba(20,12,28,0.8)", to: "rgba(20,12,28,0)" },
    particle: null,
  },
  {
    id: "christmas",
    name: "Christmas",
    emoji: "🎄",
    accent: "#1f5d33",
    frameColors: ["#1f5d33", "#c0392b"],
    banner: {
      text: "Merry Christmas",
      from: "rgba(20,12,28,0.86)",
      to: "rgba(20,12,28,0)",
    },
    particle: snowParticle,
  },
  {
    id: "newyear",
    name: "New Year",
    emoji: "🎊",
    accent: "#1b2a4a",
    frameColors: ["#1b2a4a", "#f5c531"],
    banner: {
      text: "Happy New Year",
      from: "rgba(11,16,40,0.86)",
      to: "rgba(11,16,40,0)",
    },
    particle: confettiParticle,
  },
  {
    id: "valentine",
    name: "Valentine",
    emoji: "💕",
    accent: "#c0396f",
    frameColors: ["#c0396f", "#f8b8c8"],
    banner: {
      text: "Happy Valentine's Day",
      from: "rgba(60,12,36,0.82)",
      to: "rgba(60,12,36,0)",
    },
    particle: heartParticle,
  },
  {
    id: "sinhala-newyear",
    name: "Sinhala New Year",
    emoji: "🌸",
    accent: "#b5471f",
    frameColors: ["#b5471f", "#e8a33d"],
    banner: {
      text: "Suba Aluth Avuruddak",
      from: "rgba(45,18,10,0.82)",
      to: "rgba(45,18,10,0)",
    },
    particle: petalParticle,
  },
  {
    id: "vesak",
    name: "Vesak",
    emoji: "🏮",
    accent: "#c9a227",
    frameColors: ["#c9a227", "#fff4d6"],
    banner: {
      text: "Happy Vesak",
      from: "rgba(30,22,8,0.8)",
      to: "rgba(30,22,8,0)",
    },
    particle: lanternParticle,
  },
  {
    id: "superhero",
    name: "Superhero Day",
    emoji: "🦸",
    accent: "#1f3f8f",
    frameColors: ["#1f3f8f", "#d6312d"],
    banner: {
      text: "Superhero Day",
      from: "rgba(12,18,45,0.84)",
      to: "rgba(12,18,45,0)",
    },
    particle: burstParticle,
  },
  {
    id: "dinosaur",
    name: "Dino Day",
    emoji: "🦕",
    accent: "#2f6b3f",
    frameColors: ["#2f6b3f", "#c9a227"],
    banner: {
      text: "Dino Day",
      from: "rgba(16,32,20,0.8)",
      to: "rgba(16,32,20,0)",
    },
    particle: leafParticle,
  },
];

const themeById = new Map(THEMES.map((t) => [t.id, t]));
export const DEFAULT_THEME = "christmas";
export const FALLBACK_THEME = THEMES[0];

export function findTheme(id) {
  return themeById.get(id) || FALLBACK_THEME;
}

export function themeIds() {
  return THEMES.map((t) => t.id);
}

/* ------------------------------------------------------------------ *
 * Photobooth settings — theme + branding, stored on the workspace.
 * ------------------------------------------------------------------ */

const TEXT = (v, fallback, len) =>
  typeof v === "string" && v.trim()
    ? v.trim().slice(0, len)
    : fallback;

export function defaultPhotoboothSettings() {
  return {
    enabled: false,
    theme: DEFAULT_THEME,
    branding: {
      companyName: "",
      eventTitle: "",
      eventDate: "",
      logo: null, // local file reference, like markers
      poweredBy: true,
    },
  };
}

export function validatePhotoboothSettings(input) {
  const base = defaultPhotoboothSettings();
  if (!input || typeof input !== "object") return base;
  const branding = {
    companyName: TEXT(input.branding?.companyName, "", 60),
    eventTitle: TEXT(input.branding?.eventTitle, "", 60),
    eventDate: TEXT(input.branding?.eventDate, "", 40),
    poweredBy: input.branding?.poweredBy !== false,
    logo:
      typeof input.branding?.logo === "string" &&
      input.branding.logo.length < 400
        ? input.branding.logo
        : null,
  };
  return {
    enabled: input.enabled === true,
    theme: themeById.has(input.theme) ? input.theme : DEFAULT_THEME,
    branding,
  };
}

export function isPhotoboothEnabled(settings) {
  return !!settings?.enabled;
}

/* ------------------------------------------------------------------ *
 * Particle factories
 *
 * Each returns { create(count,w,h), update(p,dt,w,h,now), draw(ctx,p) }.
 * Particles are plain objects mutated in place by update().
 * ------------------------------------------------------------------ */

function snowParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 3.2,
        s: 18 + Math.random() * 52,
        drift: Math.random() * Math.PI * 2,
        a: 0.4 + Math.random() * 0.5,
      }));
    },
    update(p, dt, w, h, now) {
      p.y += p.s * dt;
      p.x += Math.sin(now / 1000 + p.drift) * 0.5;
      if (p.y > h + 4) {
        p.y = -4;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.globalAlpha = p.a;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    },
  };
}

const CONFETTI_COLORS = [
  "#e74c3c",
  "#f1c40f",
  "#2ecc71",
  "#3498db",
  "#9b59b6",
  "#e67e22",
];

function confettiParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h - h,
        w: 4 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        s: 40 + Math.random() * 90,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 6,
        drift: (Math.random() - 0.5) * 30,
        c: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
        a: 0.7 + Math.random() * 0.3,
      }));
    },
    update(p, dt, w, h) {
      p.y += p.s * dt;
      p.x += p.drift * dt;
      p.rot += p.spin * dt;
      if (p.y > h + 12) {
        p.y = -12 - Math.random() * 40;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    },
  };
}

const HEART_COLORS = ["#e84393", "#fd79a8", "#ff7675", "#fab1a0"];

function heartParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: h + Math.random() * h,
        s: 20 + Math.random() * 50,
        size: 6 + Math.random() * 10,
        drift: Math.random() * Math.PI * 2,
        sway: 0.4 + Math.random() * 0.8,
        c: HEART_COLORS[(Math.random() * HEART_COLORS.length) | 0],
        a: 0.45 + Math.random() * 0.45,
      }));
    },
    update(p, dt, w, h, now) {
      p.y -= p.s * dt;
      p.x += Math.sin(now / 1200 + p.drift) * p.sway;
      if (p.y < -20) {
        p.y = h + 20;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      ctx.scale(p.size / 10, p.size / 10);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.bezierCurveTo(-5, -2, -5, -8, 0, -4);
      ctx.bezierCurveTo(5, -8, 5, -2, 0, 3);
      ctx.fill();
      ctx.restore();
    },
  };
}

const PETAL_COLORS = ["#f08a3c", "#e8a33d", "#f6c453", "#d9531e", "#ef6c4a"];

function petalParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h - h * 0.5,
        s: 16 + Math.random() * 40,
        size: 5 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2.5,
        sway: 0.5 + Math.random(),
        c: PETAL_COLORS[(Math.random() * PETAL_COLORS.length) | 0],
        a: 0.55 + Math.random() * 0.4,
      }));
    },
    update(p, dt, w, h, now) {
      p.y += p.s * dt;
      p.x += Math.sin(now / 1400 + p.rot) * p.sway;
      p.rot += p.spin * dt;
      if (p.y > h + 12) {
        p.y = -12;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.size / 8, 1.3);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
}

function lanternParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: h + Math.random() * h,
        s: 8 + Math.random() * 22,
        size: 8 + Math.random() * 10,
        drift: Math.random() * Math.PI * 2,
        sway: 0.3 + Math.random() * 0.6,
        a: 0.5 + Math.random() * 0.4,
        glow: 0.6 + Math.random() * 0.4,
      }));
    },
    update(p, dt, w, h, now) {
      p.y -= p.s * dt;
      p.x += Math.sin(now / 1600 + p.drift) * p.sway;
      if (p.y < -24) {
        p.y = h + 24;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      const r = p.size;
      // warm glow
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.6);
      g.addColorStop(0, `rgba(255,210,120,${p.glow})`);
      g.addColorStop(1, "rgba(255,210,120,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.6, 0, Math.PI * 2);
      ctx.fill();
      // lantern body
      ctx.fillStyle = "#c0392b";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.7, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f5c531";
      ctx.fillRect(-r * 0.4, -r * 1.15, r * 0.8, r * 0.25);
      ctx.restore();
    },
  };
}

const BURST_COLORS = ["#ffd23f", "#ff6b35", "#ee2b47", "#3a86ff", "#ffffff"];

function burstParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        size: 4 + Math.random() * 10,
        rot: Math.random() * Math.PI,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2,
        c: BURST_COLORS[(Math.random() * BURST_COLORS.length) | 0],
        a: 0.3 + Math.random() * 0.4,
      }));
    },
    update(p, dt, w, h, now) {
      p.phase += p.speed * dt;
      p.a = 0.2 + (Math.sin(p.phase) * 0.5 + 0.5) * 0.5;
      // slow drift
      p.y -= 6 * dt;
      if (p.y < -16) {
        p.y = h + 16;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.a);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      // 4-point spark / burst star
      const s = p.size;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? s * 0.4 : s;
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
  };
}

function leafParticle() {
  return {
    create(count, w, h) {
      return Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h - h * 0.5,
        s: 14 + Math.random() * 34,
        size: 7 + Math.random() * 9,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2,
        sway: 0.4 + Math.random(),
        c: Math.random() > 0.5 ? "#3d8c54" : "#c9a227",
        a: 0.5 + Math.random() * 0.4,
      }));
    },
    update(p, dt, w, h, now) {
      p.y += p.s * dt;
      p.x += Math.sin(now / 1300 + p.rot) * p.sway;
      p.rot += p.spin * dt;
      if (p.y > h + 14) {
        p.y = -14;
        p.x = Math.random() * w;
      }
    },
    draw(ctx, p) {
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.lineTo(p.size, 0);
      ctx.stroke();
      ctx.restore();
    },
  };
}

/* ------------------------------------------------------------------ *
 * Live overlay runner
 *
 * Drives a transparent <canvas> over the AR camera using the active
 * theme's particle system. Returns a stop() so React can clean up.
 * ------------------------------------------------------------------ */

export function startParticleOverlay(canvas, host, theme) {
  if (!theme?.particle) return () => {};
  const ctx = canvas.getContext("2d");
  const sys = theme.particle();
  let particles = [];
  let raf;
  const resize = () => {
    canvas.width = host.clientWidth;
    canvas.height = host.clientHeight;
    const count = Math.max(
      40,
      Math.round((canvas.width * canvas.height) / 11000),
    );
    particles = sys.create(count, canvas.width, canvas.height);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  let prev = performance.now();
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      sys.update(p, dt, canvas.width, canvas.height, now);
      sys.draw(ctx, p);
    }
    ctx.globalAlpha = 1;
  };
  tick();
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}

/* ------------------------------------------------------------------ *
 * Photo overlay — frame + banner + branding
 *
 * Draws onto the captured-photo canvas (after video + 3D + particles).
 * ------------------------------------------------------------------ */

export function drawThemeFrame(ctx, w, h, theme) {
  const inset = Math.round(Math.min(w, h) * 0.035);
  const line = Math.max(4, Math.round(Math.min(w, h) * 0.012));
  const colors = theme.frameColors || [theme.accent];
  let offset = 0;
  for (const color of colors) {
    ctx.strokeStyle = color;
    ctx.lineWidth = offset === 0 ? line : Math.max(2, line * 0.5);
    ctx.strokeRect(
      inset + offset,
      inset + offset,
      w - (inset + offset) * 2,
      h - (inset + offset) * 2,
    );
    offset += ctx.lineWidth;
  }
}

export function drawBanner(ctx, w, h, theme, fallback) {
  const text = theme.banner?.text || fallback;
  if (!text) return;
  const bannerH = Math.round(h * 0.1);
  const gradient = ctx.createLinearGradient(0, 0, 0, bannerH);
  gradient.addColorStop(0, theme.banner.from);
  gradient.addColorStop(1, theme.banner.to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, bannerH);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe9b3";
  ctx.font = `700 ${Math.round(h * 0.052)}px "DM Sans", "Noto Sans Sinhala", system-ui, sans-serif`;
  ctx.fillText(text, w / 2, bannerH * 0.5);
}

/**
 * Draws the branding block onto a captured photo.
 *  - company logo top-right (if provided)
 *  - event title + company name + date along the bottom
 *  - "Powered by WonderLab AR" credit bottom-centre
 */
export async function drawBranding(ctx, w, h, branding, logoImg) {
  if (!branding) return;
  const inset = Math.round(Math.min(w, h) * 0.035);
  const line = Math.max(4, Math.round(Math.min(w, h) * 0.012));
  const barH = Math.round(h * 0.16);
  const baseY = h - barH;

  // Bottom gradient bar
  const grad = ctx.createLinearGradient(0, baseY, 0, h);
  grad.addColorStop(0, "rgba(12,8,18,0)");
  grad.addColorStop(0.35, "rgba(12,8,18,0.7)");
  grad.addColorStop(1, "rgba(12,8,18,0.92)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, baseY, w, barH);

  const pad = inset + line + Math.round(w * 0.03);
  const fontSize = (n) => Math.round(h * n);

  // Company logo (top-right corner)
  if (logoImg && logoImg.naturalWidth) {
    const logoMaxW = Math.round(w * 0.22);
    const logoMaxH = Math.round(h * 0.1);
    const ratio = Math.min(
      logoMaxW / logoImg.naturalWidth,
      logoMaxH / logoImg.naturalHeight,
    );
    const lw = logoImg.naturalWidth * ratio;
    const lh = logoImg.naturalHeight * ratio;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(logoImg, w - pad - lw, pad + Math.round(h * 0.015), lw, lh);
    ctx.globalAlpha = 1;
  }

  // Bottom-left text block: event title / company / date
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  let ty = h - pad - fontSize(0.05);
  if (branding.eventTitle) {
    ctx.fillStyle = "#ffe9b3";
    ctx.font = `700 ${fontSize(0.045)}px "DM Sans", "Noto Sans Sinhala", system-ui, sans-serif`;
    ctx.fillText(String(branding.eventTitle).slice(0, 60), pad, ty);
    ty -= fontSize(0.055);
  }
  if (branding.companyName) {
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 ${fontSize(0.03)}px "DM Sans", system-ui, sans-serif`;
    ctx.fillText(String(branding.companyName).slice(0, 60), pad, ty);
    ty -= fontSize(0.035);
  }
  if (branding.eventDate) {
    ctx.fillStyle = "#e0cde9";
    ctx.font = `500 ${fontSize(0.026)}px "DM Sans", system-ui, sans-serif`;
    ctx.fillText(String(branding.eventDate).slice(0, 40), pad, ty);
  }

  // "Powered by WonderLab AR" — bottom centre
  if (branding.poweredBy !== false) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,233,179,0.92)";
    ctx.font = `600 ${fontSize(0.022)}px "DM Sans", system-ui, sans-serif`;
    ctx.fillText("Powered by WonderLab AR", w / 2, h - inset - line - 6);
  }
}
