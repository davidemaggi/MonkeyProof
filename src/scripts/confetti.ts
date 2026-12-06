/* One-off confetti burst on 28/04, once per year, never with reduced motion. */
const KEY = "mp.birthday";
const COLORS = ["#fb923c", "#facc15", "#f472b6", "#60a5fa", "#4ade80", "#a78bfa"];

export const maybeBirthdayConfetti = () => {
  if (document.documentElement.dataset.birthday !== "true") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const year = String(new Date().getFullYear());
  try {
    if (localStorage.getItem(KEY) === year) return;
    localStorage.setItem(KEY, year);
  } catch {
    return;
  }

  const layer = document.createElement("div");
  layer.className = "confetti";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 90; i++) {
    const piece = document.createElement("span");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = COLORS[i % COLORS.length];
    piece.style.animationDelay = `${Math.random() * 0.8}s`;
    piece.style.animationDuration = `${2.4 + Math.random() * 1.6}s`;
    piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 160}px`);
    piece.style.setProperty("--spin", `${(Math.random() - 0.5) * 1080}deg`);
    layer.append(piece);
  }
  document.body.append(layer);
  window.setTimeout(() => layer.remove(), 5000);
};
