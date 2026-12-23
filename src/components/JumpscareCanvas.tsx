import { useEffect, useRef } from 'react';

interface JumpscareCanvasProps {
  active: boolean;
  reduceFlash: boolean;
}

export function JumpscareCanvas({ active, reduceFlash }: JumpscareCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const elapsed = (now - start) / 1000;
      const w = (canvas.width = 960);
      const h = (canvas.height = 540);

      // Deep crimson/ash strobe backdrop
      const flicker = Math.sin(elapsed * 46) > 0.25 ? 1 : 0;
      ctx.fillStyle = flicker && !reduceFlash ? '#1e0408' : '#060103';
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical hair/static scratch lines
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.16)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const lx = Math.random() * w;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx + (Math.random() - 0.5) * 40, h);
        ctx.stroke();
      }

      const cx = w * 0.5 + (Math.random() - 0.5) * 14;
      const cy = h * 0.49 + (Math.random() - 0.5) * 12;
      const zoom = 1.0 + Math.min(0.45, elapsed * 0.65);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.rotate(Math.sin(elapsed * 22) * 0.055);

      // Draped dark Mexican rebozo framing lower shoulders
      ctx.fillStyle = '#1b070d';
      ctx.beginPath();
      ctx.moveTo(-260, 260);
      ctx.quadraticCurveTo(-150, 90, 0, 120);
      ctx.quadraticCurveTo(150, 90, 260, 260);
      ctx.closePath();
      ctx.fill();

      // Long yurei back hair halo
      ctx.fillStyle = '#030306';
      ctx.beginPath();
      ctx.ellipse(0, -18, 178, 232, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pale porcelain-ash face
      const faceGrad = ctx.createRadialGradient(0, -18, 18, 0, 0, 165);
      faceGrad.addColorStop(0, '#eae2dc');
      faceGrad.addColorStop(0.65, '#bbb0a8');
      faceGrad.addColorStop(1, '#4a3d3b');
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      ctx.ellipse(0, 6, 114, 152, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sunken bruised forehead & cheekbone shading
      ctx.fillStyle = 'rgba(20, 8, 12, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-56, 36, 36, 16, -0.2, 0, Math.PI * 2);
      ctx.ellipse(56, 36, 36, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Deep hollow eyes
      ctx.fillStyle = '#0c0204';
      ctx.beginPath();
      ctx.ellipse(-44, -14, 29, 20, -0.18, 0, Math.PI * 2);
      ctx.ellipse(44, -14, 29, 20, 0.18, 0, Math.PI * 2);
      ctx.fill();

      // Piercing ember pupils
      ctx.fillStyle = '#ff2a4b';
      ctx.beginPath();
      ctx.arc(-44, -12, 7.5, 0, Math.PI * 2);
      ctx.arc(44, -12, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe5e9';
      ctx.beginPath();
      ctx.arc(-45, -13, 2.5, 0, Math.PI * 2);
      ctx.arc(43, -13, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Thin darkened nose shadow
      ctx.strokeStyle = 'rgba(24, 10, 14, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(-9, 34);
      ctx.lineTo(10, 34);
      ctx.stroke();

      // Tall unhinged screaming mouth
      const mouthOpen = 52 + Math.sin(elapsed * 42) * 14;
      ctx.fillStyle = '#0a0002';
      ctx.beginPath();
      ctx.ellipse(0, 92, 42, mouthOpen, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle teeth highlights
      ctx.fillStyle = '#c9bfb8';
      for (let t = -24; t <= 24; t += 12) {
        ctx.fillRect(t - 3, 92 - mouthOpen + 5, 6, 12);
      }

      // Cascading foreground hair strands slashing over face
      ctx.strokeStyle = '#040407';
      for (let i = -8; i <= 8; i++) {
        const sx = i * 19;
        const sideFactor = Math.abs(i) > 3 ? 1 : 0.42;
        ctx.lineWidth = 10 + Math.abs(i) * 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, -185);
        ctx.quadraticCurveTo(
          sx * 1.18 + Math.sin(elapsed * 18 + i) * 8,
          -20,
          sx * (1.28 + sideFactor * 0.2),
          145 + sideFactor * 110,
        );
        ctx.stroke();
      }

      ctx.restore();

      // Outer crimson/black radial vignette
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.2, w * 0.5, h * 0.5, w * 0.62);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(0.75, 'rgba(30,0,6,0.45)');
      vig.addColorStop(1, 'rgba(4,0,2,0.92)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, reduceFlash]);

  if (!active) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040002] overflow-hidden">
      <div
        className={`absolute inset-0 bg-[#f6ebe0] pointer-events-none ${reduceFlash ? 'opacity-15' : 'flash-fade'}`}
      />
      <canvas ref={canvasRef} className="w-full h-full object-cover jumpscare-shake" />
    </div>
  );
}
