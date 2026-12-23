import { useEffect, useRef } from 'react';

type ParticleKind = 'tier1' | 'tier2' | 'blocked';

interface FlowParticle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pauseLeft: number;
  pausedAlready: boolean;
  bounced: boolean;
  alpha: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  alpha: number;
}

interface LuminaGateMotionCanvasProps {
  className?: string;
}

/**
 * Animasi latar HTML5 Canvas 60fps bertema Lumina Gate:
 * grid gelap #0F1115, pendar lumen #1D4ED8 & #86F2E4, portal gerbang vertikal di tengah,
 * dan aliran partikel aksi 3-Tier (teal lolos, amber jeda cek, merah terpantul).
 * Menghormati prefers-reduced-motion: reduce (1 frame statis).
 */
export function LuminaGateMotionCanvas({ className = '' }: LuminaGateMotionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 1;
    let height = 1;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let frameCount = 0;
    const particles: FlowParticle[] = [];
    const ripples: Ripple[] = [];

    function resize() {
      const parent = canvas?.parentElement;
      if (!parent || !canvas || !ctx) return;
      width = Math.max(1, parent.clientWidth);
      height = Math.max(1, parent.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnParticle(initialX?: number): FlowParticle {
      const roll = Math.random();
      const kind: ParticleKind = roll < 0.5 ? 'tier1' : roll < 0.8 ? 'tier2' : 'blocked';
      const laneY =
        kind === 'tier1'
          ? height * (0.24 + Math.random() * 0.16)
          : kind === 'tier2'
            ? height * (0.46 + Math.random() * 0.12)
            : height * (0.66 + Math.random() * 0.16);
      const baseSpeed =
        kind === 'tier1' ? 1.45 + Math.random() * 0.55 : kind === 'tier2' ? 1.05 + Math.random() * 0.35 : 1.25 + Math.random() * 0.4;
      return {
        kind,
        x: initialX ?? -16,
        y: laneY,
        vx: baseSpeed,
        vy: 0,
        radius: kind === 'tier1' ? 3.2 : kind === 'tier2' ? 3.6 : 3.5,
        pauseLeft: kind === 'tier2' ? 42 : 0,
        pausedAlready: false,
        bounced: false,
        alpha: 0.92,
      };
    }

    resize();
    for (let i = 0; i < 12; i++) {
      particles.push(spawnParticle(Math.random() * width));
    }

    const observer = new ResizeObserver(() => {
      resize();
      if (prefersReduced) {
        drawFrame(false);
      }
    });
    if (canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    function drawBackgroundAndGate(gateX: number, timeSec: number) {
      if (!ctx) return;
      // Latar dasar #0F1115
      ctx.fillStyle = '#0F1115';
      ctx.fillRect(0, 0, width, height);

      // Pendar lumen biru & teal
      const blueGlow = ctx.createRadialGradient(
        gateX,
        height * 0.32,
        10,
        gateX,
        height * 0.32,
        Math.max(width, height) * 0.65
      );
      blueGlow.addColorStop(0, 'rgba(29, 78, 216, 0.34)');
      blueGlow.addColorStop(0.5, 'rgba(29, 78, 216, 0.08)');
      blueGlow.addColorStop(1, 'rgba(15, 17, 21, 0)');
      ctx.fillStyle = blueGlow;
      ctx.fillRect(0, 0, width, height);

      const tealGlow = ctx.createRadialGradient(
        gateX,
        height * 0.72,
        8,
        gateX,
        height * 0.72,
        Math.max(width, height) * 0.5
      );
      tealGlow.addColorStop(0, 'rgba(134, 242, 228, 0.22)');
      tealGlow.addColorStop(1, 'rgba(15, 17, 21, 0)');
      ctx.fillStyle = tealGlow;
      ctx.fillRect(0, 0, width, height);

      // Grid presisi tipis
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const step = 36;
      ctx.beginPath();
      for (let x = 0; x <= width; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Garis rel jalur horizontal samar
      const lanes = [height * 0.32, height * 0.52, height * 0.74];
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.setLineDash([4, 6]);
      for (const ly of lanes) {
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(width, ly);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Portal gerbang vertikal bercahaya di tengah
      const pulse = 0.75 + Math.sin(timeSec * 2.2) * 0.2;
      const gateGrad = ctx.createLinearGradient(gateX, 0, gateX, height);
      gateGrad.addColorStop(0, 'rgba(29, 78, 216, 0.08)');
      gateGrad.addColorStop(0.5, `rgba(134, 242, 228, ${0.42 * pulse})`);
      gateGrad.addColorStop(1, 'rgba(29, 78, 216, 0.12)');

      ctx.fillStyle = gateGrad;
      ctx.fillRect(gateX - 10, 0, 20, height);

      // Dua pilar vertikal gerbang
      ctx.fillStyle = 'rgba(244, 245, 247, 0.24)';
      ctx.fillRect(gateX - 11, 0, 2, height);
      ctx.fillRect(gateX + 9, 0, 2, height);

      // Garis lumen inti
      ctx.fillStyle = 'rgba(134, 242, 228, 0.85)';
      ctx.fillRect(gateX - 1, 0, 2, height);
    }

    function drawFrame(advance: boolean) {
      if (!ctx) return;
      frameCount += 1;
      const gateX = width * 0.5;
      const timeSec = frameCount / 60;

      drawBackgroundAndGate(gateX, timeSec);

      if (advance && particles.length < 18 && frameCount % 26 === 0) {
        particles.push(spawnParticle());
      }

      // Perbarui dan gambar partikel
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!p) continue;

        if (advance) {
          if (p.kind === 'tier2' && !p.pausedAlready && Math.abs(p.x - (gateX - 14)) < 3) {
            p.pauseLeft -= 1;
            if (p.pauseLeft <= 0) {
              p.pausedAlready = true;
              ripples.push({
                x: gateX,
                y: p.y,
                r: 4,
                maxR: 28,
                color: '245, 158, 11',
                alpha: 0.7,
              });
            }
          } else if (p.kind === 'blocked' && !p.bounced && p.x >= gateX - 14) {
            p.bounced = true;
            p.vx = -Math.abs(p.vx) * 0.92;
            p.vy = (Math.random() - 0.5) * 0.8;
            ripples.push({
              x: gateX - 11,
              y: p.y,
              r: 3,
              maxR: 26,
              color: '239, 68, 68',
              alpha: 0.85,
            });
          } else {
            const prevX = p.x;
            p.x += p.vx;
            p.y += p.vy;
            if (p.kind === 'tier1' && prevX < gateX && p.x >= gateX) {
              ripples.push({
                x: gateX,
                y: p.y,
                r: 4,
                maxR: 32,
                color: '134, 242, 228',
                alpha: 0.75,
              });
            }
          }

          if (p.bounced) {
            p.alpha -= 0.015;
          }
          if (p.x > width + 24 || p.x < -30 || p.alpha <= 0.04) {
            particles.splice(i, 1);
            continue;
          }
        }

        const rgb =
          p.kind === 'tier1'
            ? '134, 242, 228'
            : p.kind === 'tier2'
              ? '245, 158, 11'
              : '239, 68, 68';

        // Ekor cahaya
        const tailLen = p.bounced ? -24 : 26;
        const tail = ctx.createLinearGradient(p.x - tailLen, p.y, p.x, p.y);
        tail.addColorStop(0, `rgba(${rgb}, 0)`);
        tail.addColorStop(1, `rgba(${rgb}, ${p.alpha * 0.55})`);
        ctx.strokeStyle = tail;
        ctx.lineWidth = p.radius * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - tailLen, p.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Inti partikel
        ctx.fillStyle = `rgba(${rgb}, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Perbarui dan gambar riak gerbang
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        if (!rp) continue;
        if (advance) {
          rp.r += 0.9;
          rp.alpha -= 0.025;
          if (rp.alpha <= 0 || rp.r >= rp.maxR) {
            ripples.splice(i, 1);
            continue;
          }
        }
        ctx.strokeStyle = `rgba(${rp.color}, ${Math.max(0, rp.alpha)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (advance) {
        rafId = window.requestAnimationFrame(() => drawFrame(true));
      }
    }

    if (prefersReduced) {
      drawFrame(false);
    } else {
      rafId = window.requestAnimationFrame(() => drawFrame(true));
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <div className={`overflow-hidden bg-obsidian ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <svg
        viewBox="0 0 120 120"
        className="pointer-events-none absolute right-4 bottom-4 w-24 h-24 opacity-20"
        fill="none"
      >
        <circle cx="60" cy="60" r="46" stroke="#86F2E4" strokeWidth="1" strokeDasharray="4 6" />
        <line x1="60" y1="6" x2="60" y2="114" stroke="#1D4ED8" strokeWidth="1" />
      </svg>
    </div>
  );
}
