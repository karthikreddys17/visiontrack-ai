import type { Detection, DetectorPreset } from '../types/vision';

interface SimAgent {
  id: number;
  cls: 'car' | 'truck' | 'bus' | 'bicycle' | 'person';
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  color: string;
  roof: string;
}

export class SyntheticTrafficEnvironment {
  public readonly width = 960;
  public readonly height = 540;
  private agents: SimAgent[] = [];
  private frameCounter = 0;

  constructor() {
    this.initAgents();
  }

  initAgents(): void {
    this.frameCounter = 0;
    this.agents = [
      { id: 1, cls: 'car', x: 50, y: 264, w: 118, h: 52, vx: 3.1, vy: 0, color: '#3b82f6', roof: '#1d4ed8' },
      { id: 2, cls: 'truck', x: 520, y: 242, w: 170, h: 74, vx: 1.75, vy: 0, color: '#f59e0b', roof: '#b45309' },
      { id: 3, cls: 'car', x: 860, y: 348, w: 114, h: 52, vx: -3.7, vy: 0, color: '#ef4444', roof: '#991b1b' },
      { id: 4, cls: 'bus', x: -220, y: 342, w: 185, h: 72, vx: 2.3, vy: 0, color: '#14b8a6', roof: '#0f766e' },
      { id: 5, cls: 'bicycle', x: 260, y: 374, w: 62, h: 46, vx: -2.0, vy: 0, color: '#10b981', roof: '#047857' },
      { id: 6, cls: 'person', x: 160, y: 174, w: 30, h: 64, vx: 1.15, vy: 0.2, color: '#e879f9', roof: '#f8fafc' },
      { id: 7, cls: 'person', x: 730, y: 180, w: 28, h: 62, vx: -1.35, vy: 0.15, color: '#38bdf8', roof: '#f8fafc' },
    ];
  }

  stepAndRender(ctx: CanvasRenderingContext2D, detectorPreset: DetectorPreset): Detection[] {
    this.frameCounter += 1;
    const W = this.width;
    const H = this.height;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, 205);
    skyGrad.addColorStop(0, '#09111e');
    skyGrad.addColorStop(1, '#16243b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, 205);

    ctx.fillStyle = '#0e192d';
    const buildings: Array<[number, number, number, number]> = [
      [20, 65, 95, 140],
      [130, 40, 110, 165],
      [260, 80, 85, 125],
      [370, 32, 130, 173],
      [530, 62, 105, 143],
      [660, 48, 120, 157],
      [800, 72, 140, 133],
    ];
    for (const [bx, by, bw, bh] of buildings) {
      ctx.fillRect(bx, by, bw, bh);
    }

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 198, W, 46);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 244, W, 196);

    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 440, W, H - 440);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 24]);
    ctx.lineDashOffset = -(this.frameCounter * 2) % 52;
    ctx.beginPath();
    ctx.moveTo(0, 336);
    ctx.lineTo(W, 336);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    for (let y = 250; y < 432; y += 22) {
      ctx.fillRect(454, y, 52, 11);
    }

    const detections: Detection[] = [];
    const truck = this.agents[1];

    for (const ag of this.agents) {
      ag.x += ag.vx;
      ag.y += ag.vy;

      if (ag.cls === 'person' && (ag.y < 164 || ag.y > 194)) {
        ag.vy *= -1;
      }

      if (ag.vx > 0 && ag.x > W + 70) ag.x = -ag.w - 40;
      if (ag.vx < 0 && ag.x < -ag.w - 70) ag.x = W + 40;

      if (ag.cls === 'car' || ag.cls === 'truck' || ag.cls === 'bus') {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.roundRect(ag.x + 4, ag.y + ag.h - 6, ag.w - 8, 10, 5);
        ctx.fill();

        ctx.fillStyle = ag.color;
        ctx.beginPath();
        ctx.roundRect(ag.x, ag.y + 14, ag.w, ag.h - 20, 8);
        ctx.fill();

        ctx.fillStyle = ag.roof;
        const cabinX =
          ag.cls === 'truck'
            ? ag.x + (ag.vx > 0 ? ag.w * 0.64 : 8)
            : ag.cls === 'bus'
              ? ag.x + 10
              : ag.x + ag.w * 0.18;
        const cabinW =
          ag.cls === 'truck' ? ag.w * 0.3 : ag.cls === 'bus' ? ag.w - 20 : ag.w * 0.62;
        ctx.beginPath();
        ctx.roundRect(cabinX, ag.y, cabinW, 20, 6);
        ctx.fill();

        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(cabinX + 5, ag.y + 4, cabinW - 10, 11);

        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(ag.x + 24, ag.y + ag.h - 6, 10, 0, Math.PI * 2);
        ctx.arc(ag.x + ag.w - 24, ag.y + ag.h - 6, 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (ag.cls === 'bicycle') {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ag.x + 14, ag.y + ag.h - 10, 10, 0, Math.PI * 2);
        ctx.arc(ag.x + ag.w - 14, ag.y + ag.h - 10, 10, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = ag.color;
        ctx.beginPath();
        ctx.roundRect(ag.x + 18, ag.y + 6, 24, 24, 6);
        ctx.fill();
      } else if (ag.cls === 'person') {
        const bob = Math.sin(this.frameCounter * 0.25 + ag.id) * 2;
        ctx.fillStyle = ag.color;
        ctx.beginPath();
        ctx.roundRect(ag.x + 5, ag.y + 18 + bob, ag.w - 10, 30, 6);
        ctx.fill();

        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(ag.x + ag.w / 2, ag.y + 10 + bob, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        const stride = Math.sin(this.frameCounter * 0.25 + ag.id) * 5;
        ctx.beginPath();
        ctx.moveTo(ag.x + 11, ag.y + 46);
        ctx.lineTo(ag.x + 11 + stride, ag.y + ag.h);
        ctx.moveTo(ag.x + 19, ag.y + 46);
        ctx.lineTo(ag.x + 19 - stride, ag.y + ag.h);
        ctx.stroke();
      }

      // Realistic occlusion when Red Car (id=3) passes behind Amber Truck (id=2)
      const isOccludedByTruck =
        ag.id === 3 && Math.abs(ag.x + ag.w / 2 - (truck.x + truck.w / 2)) < 68;

      if (!isOccludedByTruck) {
        const jitterX = (Math.random() - 0.5) * 2.5;
        const jitterY = (Math.random() - 0.5) * 2.5;
        const baseScore =
          detectorPreset === 'faster-rcnn' ? 0.94 : detectorPreset === 'yolov11-medium' ? 0.91 : 0.89;
        const conf = Math.min(0.99, Math.max(0.58, baseScore + (Math.random() - 0.5) * 0.1));

        detections.push({
          bbox: [ag.x + jitterX, ag.y + jitterY, ag.w, ag.h],
          class: ag.cls,
          score: conf,
        });
      }
    }

    // Overhead Highway Sign Gantry
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(625, 195, 14, 245);
    ctx.fillStyle = '#065f46';
    ctx.beginPath();
    ctx.roundRect(575, 152, 114, 42, 6);
    ctx.fill();
    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.fillText('EXIT 42 ->', 594, 177);

    return detections;
  }
}
