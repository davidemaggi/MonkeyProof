/**
 * The banana bomb. Lazy-loaded by the hero terminal (`go-bananas`).
 *
 * The hero banana is thrown in an arc, bounces off the bottom of the
 * viewport, and blows up into five smaller bananas, which blow up too.
 * Then it grows back where it belongs. Everything is drawn on a throwaway
 * canvas that ignores the pointer and disappears when the dust settles.
 */

type Banana = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  fuse: number;
  gen: 0 | 1;
};

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  w: number;
};
type Puff = {
  x: number;
  y: number;
  r: number;
  grow: number;
  life: number;
  max: number;
};
type Blast = {
  x: number;
  y: number;
  radius: number;
  life: number;
  max: number;
};

const GRAVITY = 1900; // px/s²
const CHILDREN = 5;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** Resolves with the number of bananas that went boom. */
export async function launchBananaBomb(
  source: HTMLImageElement,
): Promise<number> {
  const sprite = await loadImage(source.currentSrc || source.src);
  const rect = source.getBoundingClientRect();
  const accent =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent-2")
      .trim() || "#3ee6ff";
  const palette = ["#fff4c2", "#ffe265", "#ffc23d", "#ff8e00", accent];

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100dvh",
    pointerEvents: "none",
    zIndex: "var(--z-overlay)",
  });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;

  let W = 0;
  let H = 0;
  const fit = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  fit();
  window.addEventListener("resize", fit);

  const shakeTarget = document.querySelector<HTMLElement>(".hero");
  let shake = 0;
  let detonated = 0;

  // Throw it towards the middle of the screen.
  const startX = rect.left + rect.width / 2;
  const dir = startX < W / 2 ? 1 : -1;
  const bananas: Banana[] = [
    {
      x: startX,
      y: rect.top + rect.height / 2,
      vx: dir * Math.min(Math.max(W * 0.42, 280), 720),
      vy: -Math.min(Math.max(H * 1.15, 720), 1150),
      rot: 0,
      vr: dir * 9,
      size: rect.width,
      fuse: 1.75,
      gen: 0,
    },
  ];
  const sparks: Spark[] = [];
  const puffs: Puff[] = [];
  const blasts: Blast[] = [];

  source.classList.remove("is-regrowing");
  source.classList.add("is-thrown");

  const explode = (b: Banana) => {
    detonated++;
    const big = b.gen === 0;
    blasts.push({
      x: b.x,
      y: b.y,
      radius: big ? 150 : 85,
      life: 0,
      max: big ? 0.5 : 0.38,
    });
    shake = Math.max(shake, big ? 16 : 7);

    for (let i = 0; i < (big ? 42 : 18); i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(big ? 350 : 220, big ? 1100 : 650);
      const max = rand(0.35, big ? 0.9 : 0.6);
      sparks.push({
        x: b.x,
        y: b.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: max,
        max,
        color: palette[Math.floor(Math.random() * palette.length)],
        w: rand(1.5, big ? 3.5 : 2.5),
      });
    }

    for (let i = 0; i < (big ? 9 : 4); i++) {
      const max = rand(0.8, 1.4);
      puffs.push({
        x: b.x + rand(-20, 20),
        y: b.y + rand(-20, 20),
        r: rand(10, big ? 30 : 18),
        grow: rand(30, big ? 80 : 45),
        life: max,
        max,
      });
    }

    if (big) {
      for (let i = 0; i < CHILDREN; i++) {
        const spread = (i / (CHILDREN - 1) - 0.5) * 2; // -1 .. 1
        bananas.push({
          x: b.x,
          y: b.y - 6,
          vx: spread * rand(320, 520),
          vy: -rand(780, 1150),
          rot: rand(0, Math.PI * 2),
          vr: rand(-14, 14),
          size: b.size * 0.55,
          fuse: 0.95 + i * 0.14 + rand(0, 0.18),
          gen: 1,
        });
      }
    }
  };

  const step = (dt: number) => {
    const floor = H - 6;

    for (let i = bananas.length - 1; i >= 0; i--) {
      const b = bananas[i];
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      b.fuse -= dt;

      const half = b.size / 2;
      if (b.y > floor - half && b.vy > 0) {
        b.y = floor - half;
        b.vy *= -0.48;
        b.vx *= 0.8;
        b.vr *= 0.6;
      }
      if ((b.x < half && b.vx < 0) || (b.x > W - half && b.vx > 0))
        b.vx *= -0.7;

      if (b.fuse <= 0) {
        bananas.splice(i, 1);
        explode(b);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      const drag = Math.exp(-2.6 * dt);
      s.vx *= drag;
      s.vy = s.vy * drag + 700 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.r += p.grow * dt;
      p.y -= 24 * dt;
      p.life -= dt;
      if (p.life <= 0) puffs.splice(i, 1);
    }

    for (let i = blasts.length - 1; i >= 0; i--) {
      blasts[i].life += dt;
      if (blasts[i].life >= blasts[i].max) blasts.splice(i, 1);
    }

    shake *= Math.exp(-9 * dt);
    if (shake < 0.3) shake = 0;
  };

  const draw = (time: number) => {
    ctx.clearRect(0, 0, W, H);

    for (const p of puffs) {
      const a = (p.life / p.max) * 0.22;
      ctx.fillStyle = `rgba(214, 210, 232, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "lighter";
    for (const b of blasts) {
      const t = b.life / b.max;
      const r = Math.max(1, b.radius * easeOutCubic(t));
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
      g.addColorStop(0, `rgba(255, 250, 225, ${1 - t})`);
      g.addColorStop(0.35, `rgba(255, 214, 80, ${(1 - t) * 0.9})`);
      g.addColorStop(1, "rgba(255, 120, 20, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 244, 200, ${(1 - t) * 0.8})`;
      ctx.lineWidth = 3 * (1 - t) + 0.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 1.35, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.lineCap = "round";
    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, (s.life / s.max) * 1.6);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.w;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.022, s.y - s.vy * 0.022);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    for (const b of bananas) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      // Fuse about to blow: the banana starts to throb.
      const throb = b.fuse < 0.45 ? 1 + Math.sin(time / 28) * 0.08 : 1;
      const s = b.size * throb;
      ctx.drawImage(sprite, -s / 2, -s / 2, s, s);
      // The lit stem.
      const flicker = rand(0.6, 1);
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255, 220, 120, ${flicker})`;
      ctx.beginPath();
      ctx.arc(
        -s * 0.3,
        -s * 0.42,
        Math.max(2, s * 0.06) * flicker,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }

    if (shakeTarget) {
      shakeTarget.style.transform = shake
        ? `translate3d(${rand(-shake, shake)}px, ${rand(-shake, shake) * 0.6}px, 0)`
        : "";
    }
  };

  await new Promise<void>((resolve) => {
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      step(dt);
      draw(now);
      if (bananas.length || sparks.length || puffs.length || blasts.length) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });

  window.removeEventListener("resize", fit);
  canvas.remove();
  if (shakeTarget) shakeTarget.style.transform = "";
  source.classList.remove("is-thrown");
  void source.offsetWidth; // restart the regrow animation
  source.classList.add("is-regrowing");
  source.addEventListener(
    "animationend",
    () => source.classList.remove("is-regrowing"),
    { once: true },
  );

  return detonated;
}
