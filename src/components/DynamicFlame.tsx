import { useEffect, useRef } from 'react';

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
}

/**
 * Multi-harmonic continuous flame height function returning organic,
 * seamless licking flame peaks (zero repeated icon shapes).
 */
function sampleFlameHeight(
  u: number,
  t: number,
  maxH: number,
  phaseOffset: number,
  rampFromLeft: boolean
): number {
  // Smooth envelope: gentle taper on the far left & right edges, taller sweep toward the right
  const leftEdge = Math.min(1, u / 0.08);
  const rightEdge = Math.min(1, (1 - u) / 0.04);
  const envelope = rampFromLeft
    ? leftEdge * rightEdge * (0.45 + 0.55 * Math.pow(u, 0.75))
    : Math.sin(u * Math.PI);

  // Sum of inharmonic traveling waves creates organic, never-repeating licking flames
  const w1 = Math.sin(u * 19.0 - t * 6.8 + phaseOffset);
  const w2 = Math.sin(u * 33.0 + t * 9.4 + phaseOffset * 1.7) * 0.55;
  const w3 = Math.sin(u * 57.0 - t * 13.2 + phaseOffset * 2.3) * 0.32;
  const w4 = Math.sin(u * 91.0 - t * 17.5 + phaseOffset * 0.9) * 0.16;

  // Sharpen peaks slightly (`pow`) so tips lick upward like real fire tongues
  const raw = (w1 + w2 + w3 + w4 + 2.03) / 4.06; // ~[0, 1]
  const licked = 0.28 + 0.72 * Math.pow(Math.max(0, Math.min(1, raw)), 1.35);

  return maxH * envelope * licked;
}

/**
 * Draws one continuous sheet-of-fire polygon with wind-swept tips curling right.
 */
function drawFlameSheet(
  ctx: CanvasRenderingContext2D,
  width: number,
  baseY: number,
  maxH: number,
  t: number,
  phaseOffset: number,
  rampFromLeft: boolean,
  grad: CanvasGradient,
  windShear: number
): void {
  const samples = Math.max(48, Math.floor(width / 5));

  ctx.beginPath();
  ctx.moveTo(0, baseY);

  let prevX = 0;
  let prevY = baseY;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const h = sampleFlameHeight(u, t, maxH, phaseOffset, rampFromLeft);
    // Subtle rightward curl proportional to flame height (matches dynamic roaring fire)
    const x = Math.min(width, u * width + (h / Math.max(1, maxH)) * windShear);
    const y = baseY - h;

    if (i === 0) {
      ctx.lineTo(x, y);
    } else {
      const mx = (prevX + x) * 0.5;
      const my = (prevY + y) * 0.5;
      ctx.quadraticCurveTo(prevX, prevY, mx, my);
    }
    prevX = x;
    prevY = y;
  }

  ctx.lineTo(width, baseY);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
}

/**
 * Continuous 60fps Canvas roaring flame sheet rising seamlessly along the entire
 * 100% full power bar (no discrete icons or emojis).
 */
export function PowerBarFlames({ isBoosted = false }: { isBoosted?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const embers: Ember[] = [];
    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;

      const rect = canvas.getBoundingClientRect();
      const W = rect.width;
      const H = rect.height;
      if (W <= 0 || H <= 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const baseY = H - 2;
      ctx.clearRect(0, 0, W, H);

      // Soft radiant heat glow hugging the bar
      ctx.save();
      const ambientGrad = ctx.createLinearGradient(0, baseY, 0, baseY - 26);
      ambientGrad.addColorStop(
        0,
        isBoosted ? 'rgba(220, 38, 38, 0.55)' : 'rgba(249, 115, 22, 0.5)'
      );
      ambientGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = ambientGrad;
      ctx.fillRect(0, baseY - 26, W, 26);

      // Layer 1: Deep crimson-orange roaring outer flame wall
      const outerGrad = ctx.createLinearGradient(0, baseY, 0, baseY - H * 0.92);
      outerGrad.addColorStop(0, isBoosted ? 'rgba(185, 28, 28, 0.95)' : 'rgba(220, 38, 38, 0.92)');
      outerGrad.addColorStop(0.45, isBoosted ? 'rgba(239, 68, 68, 0.85)' : 'rgba(249, 115, 22, 0.84)');
      outerGrad.addColorStop(0.85, 'rgba(251, 146, 60, 0.45)');
      outerGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      drawFlameSheet(ctx, W, baseY, H * 0.88, t, 0, true, outerGrad, 10);

      // Additive blending for luminous overlapping fire layers
      ctx.globalCompositeOperation = 'lighter';

      // Layer 2: Bright orange-gold turbulent mid flame sheet
      const midGrad = ctx.createLinearGradient(0, baseY, 0, baseY - H * 0.7);
      midGrad.addColorStop(0, 'rgba(249, 115, 22, 0.85)');
      midGrad.addColorStop(0.55, 'rgba(250, 204, 21, 0.72)');
      midGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      drawFlameSheet(ctx, W, baseY, H * 0.66, t * 1.18, 2.4, true, midGrad, 7);

      // Layer 3: White-hot inner core hugging the power bar top
      const coreGrad = ctx.createLinearGradient(0, baseY, 0, baseY - H * 0.4);
      coreGrad.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      coreGrad.addColorStop(0.6, 'rgba(253, 224, 71, 0.55)');
      coreGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      drawFlameSheet(ctx, W, baseY, H * 0.38, t * 1.4, 5.1, true, coreGrad, 4);

      // Spawn & update floating glowing embers detaching from the flame peaks
      if (embers.length < 28 && Math.random() < 0.55) {
        // Bias spawn toward the hotter middle/right side
        const u = Math.pow(Math.random(), 0.72);
        const peakH = sampleFlameHeight(u, t, H * 0.75, 0, true);
        embers.push({
          x: u * W,
          y: baseY - peakH * (0.55 + Math.random() * 0.45),
          vx: 14 + Math.random() * 28,
          vy: -(24 + Math.random() * 36),
          life: 0.35 + Math.random() * 0.45,
          maxLife: 0.8,
          radius: 1.0 + Math.random() * 1.6,
        });
      }

      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.life -= dt;
        if (e.life <= 0) {
          embers.splice(i, 1);
          continue;
        }
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy *= Math.exp(-1.5 * dt);
        const alpha = Math.max(0, Math.min(1, e.life / e.maxLife));
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * alpha + 0.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha * 0.95})`;
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [isBoosted]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-9 left-0 w-full h-11 z-20"
    />
  );
}

/**
 * Continuous live Canvas flame wall burning along the ENTIRE top edge of a
 * Player HUD Card when that player is on a >= 2-ball streak.
 */
export function PlayerCardTopFlames({ intense = false }: { intense?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const embers: Ember[] = [];
    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;

      const rect = canvas.getBoundingClientRect();
      const W = rect.width;
      const H = rect.height;
      if (W <= 0 || H <= 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const baseY = H - 1;
      const heightScale = intense ? 0.94 : 0.78;
      ctx.clearRect(0, 0, W, H);
      ctx.save();

      // Soft warm heat glow along the card top border
      const ambientGrad = ctx.createLinearGradient(0, baseY, 0, baseY - 22);
      ambientGrad.addColorStop(0, 'rgba(249, 115, 22, 0.45)');
      ambientGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = ambientGrad;
      ctx.fillRect(0, baseY - 22, W, 22);

      // Layer 1: Deep crimson-orange roaring outer flame wall across the full card top
      const outerGrad = ctx.createLinearGradient(0, baseY, 0, baseY - H * heightScale);
      outerGrad.addColorStop(0, 'rgba(220, 38, 38, 0.94)');
      outerGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.85)');
      outerGrad.addColorStop(0.85, 'rgba(251, 146, 60, 0.42)');
      outerGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      drawFlameSheet(ctx, W, baseY, H * heightScale, t, 0.7, false, outerGrad, 6);

      ctx.globalCompositeOperation = 'lighter';

      // Layer 2: Vivid orange-gold mid flame sheet
      const midGrad = ctx.createLinearGradient(0, baseY, 0, baseY - H * heightScale * 0.75);
      midGrad.addColorStop(0, 'rgba(249, 115, 22, 0.85)');
      midGrad.addColorStop(0.6, 'rgba(253, 224, 71, 0.72)');
      midGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      drawFlameSheet(ctx, W, baseY, H * heightScale * 0.72, t * 1.18, 2.9, false, midGrad, 4);

      // Layer 3: White-hot inner core hugging the top rim
      const coreGrad = ctx.createLinearGradient(0, baseY, 0, baseY - H * heightScale * 0.42);
      coreGrad.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      coreGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      drawFlameSheet(ctx, W, baseY, H * heightScale * 0.4, t * 1.42, 5.4, false, coreGrad, 2);

      // Rising glowing embers across the whole top edge
      if (embers.length < 22 && Math.random() < 0.48) {
        const u = 0.06 + Math.random() * 0.88;
        const peakH = sampleFlameHeight(u, t, H * heightScale, 0.7, false);
        embers.push({
          x: u * W,
          y: baseY - peakH * (0.5 + Math.random() * 0.5),
          vx: (Math.random() - 0.5) * 18,
          vy: -(20 + Math.random() * 30),
          life: 0.35 + Math.random() * 0.4,
          maxLife: 0.75,
          radius: 1.0 + Math.random() * 1.4,
        });
      }

      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.life -= dt;
        if (e.life <= 0) {
          embers.splice(i, 1);
          continue;
        }
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const alpha = Math.max(0, Math.min(1, e.life / e.maxLife));
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * alpha + 0.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha * 0.95})`;
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [intense]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-8 left-3 right-3 w-[calc(100%-1.5rem)] h-9 z-20"
    />
  );
}

interface StreakFireBadgeProps {
  label: string;
}

/**
 * Clean, readable glowing pill badge showing the player's current streak count
 * inside the Player HUD Card (while the full flame wall burns along the top edge).
 */
export function StreakFireBadge({ label }: StreakFireBadgeProps) {
  return (
    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-gradient-to-r from-orange-600/35 via-amber-500/30 to-rose-600/35 border border-orange-400/75 shadow-[0_0_16px_rgba(249,115,22,0.45)] shrink-0">
      <span className="text-[11px] font-black tracking-wide text-amber-100 drop-shadow-[0_1px_3px_rgba(154,52,18,0.9)] whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}
