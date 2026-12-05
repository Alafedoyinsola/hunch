"use client";

/** A dependency-free confetti burst for big moments (your first trade). */
export function confetti(colors = ["#34c27e", "#f2584c", "#f2dc6b", "#f1eee7", "#16140f"]) {
  if (typeof document === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:200;overflow:hidden";
  document.body.appendChild(layer);
  const W = window.innerWidth;
  const H = window.innerHeight;
  for (let i = 0; i < 90; i++) {
    const p = document.createElement("span");
    const size = 6 + Math.random() * 7;
    p.style.cssText = `position:absolute;left:${W / 2}px;top:${H * 0.45}px;width:${size}px;height:${size * (Math.random() < 0.5 ? 0.45 : 1)}px;background:${colors[i % colors.length]};border-radius:${Math.random() < 0.3 ? "50%" : "2px"}`;
    layer.appendChild(p);
    const angle = Math.random() * Math.PI * 2;
    const speed = 180 + Math.random() * 420;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed - 260;
    p.animate(
      [
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy + 520}px) rotate(${(Math.random() - 0.5) * 900}deg)`, opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 900, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" },
    );
  }
  window.setTimeout(() => layer.remove(), 2400);
}
