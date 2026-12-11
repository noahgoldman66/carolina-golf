import { useEffect, useRef } from "react";
import { clearCelebration, useCelebration } from "@/lib/golf";

const COLORS = ["#4B9CD3", "#13294B", "#F2B705", "#FFFFFF", "#7FC1EA"];

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

/** Full-screen Carolina Blue / Navy / Gold fireworks + banner. Triggered via celebrate(). */
export default function Fireworks() {
  const c = useCelebration();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!c) return;
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    g.scale(dpr, dpr);
    const parts: P[] = [];
    const burst = (x: number, y: number) => {
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 2 + Math.random() * 5;
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color: COLORS[i % COLORS.length], size: 2 + Math.random() * 3 });
      }
    };
    const timers = [0, 350, 700, 1050, 1400, 1800].map((delay) =>
      window.setTimeout(() => burst(w * (0.15 + Math.random() * 0.7), h * (0.15 + Math.random() * 0.4)), delay),
    );
    let raf = 0;
    const tick = () => {
      g.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.vx *= 0.985;
        p.life -= 0.012;
        if (p.life <= 0) continue;
        g.globalAlpha = p.life;
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        g.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const done = window.setTimeout(clearCelebration, 4200);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      clearTimeout(done);
    };
  }, [c]);

  if (!c) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[100]" data-testid="celebration-overlay">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-x-4 top-1/3 flex justify-center">
        <div className="animate-pop-in rounded-2xl border-4 border-[#F2B705] bg-navy px-6 py-4 text-center shadow-2xl">
          <p data-testid="celebration-banner" className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {c.banner}
          </p>
          {c.sub && <p className="mt-1 text-sm font-semibold text-carolina">{c.sub}</p>}
        </div>
      </div>
    </div>
  );
}
