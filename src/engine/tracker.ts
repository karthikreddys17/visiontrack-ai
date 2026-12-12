import type { Detection, MotEvent, TrackingAlgorithm } from '../types/vision';

export const TRACK_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#60a5fa',
  '#f97316',
  '#4ade80',
  '#e879f9',
  '#facc15',
  '#22d3ee',
  '#818cf8',
  '#fb923c',
];

export function getTrackColor(id: number): string {
  return TRACK_PALETTE[(id - 1) % TRACK_PALETTE.length];
}

export interface TrackerConfig {
  algorithm: TrackingAlgorithm;
  iouThreshold: number;
  maxAge: number;
  appearanceWeight: number;
}

export interface TrackerUpdateResult {
  tracks: KalmanBoxTracker[];
  events: Array<Omit<MotEvent, 'id' | 'frame'>>;
  newRecoveries: number;
  newTripwireIn: number;
  newTripwireOut: number;
}

export class KalmanBoxTracker {
  private static nextId = 1;

  public readonly id: number;
  public label: string;
  public confidence: number;
  public x: number;
  public y: number;
  public prevX: number;
  public w: number;
  public h: number;
  public vx = 0;
  public vy = 0;
  public vw = 0;
  public vh = 0;
  public timeSinceUpdate = 0;
  public hits = 1;
  public hitStreak = 1;
  public age = 0;
  public crossedTripwire = false;
  public features: Float32Array[] = [];
  public history: Array<{ x: number; y: number }> = [];

  static resetIdCounter(): void {
    KalmanBoxTracker.nextId = 1;
  }

  static getTotalUniqueIds(): number {
    return Math.max(0, KalmanBoxTracker.nextId - 1);
  }

  constructor(
    bbox: [number, number, number, number],
    label: string,
    confidence: number,
    appearanceHist: Float32Array | null = null,
  ) {
    this.id = KalmanBoxTracker.nextId++;
    this.label = label;
    this.confidence = confidence;

    const [bx, by, bw, bh] = bbox;
    this.x = bx + bw / 2;
    this.y = by + bh / 2;
    this.prevX = this.x;
    this.w = bw;
    this.h = bh;

    if (appearanceHist) {
      this.features.push(appearanceHist);
    }

    this.history.push({ x: this.x, y: this.y });
  }

  predict(): [number, number, number, number] {
    this.prevX = this.x;
    this.x += this.vx;
    this.y += this.vy;
    this.w = Math.max(12, this.w + this.vw);
    this.h = Math.max(12, this.h + this.vh);

    this.vx *= 0.97;
    this.vy *= 0.97;
    this.vw *= 0.85;
    this.vh *= 0.85;

    this.age += 1;
    this.timeSinceUpdate += 1;
    if (this.timeSinceUpdate > 1) {
      this.hitStreak = 0;
    }
    return this.getStateBBox();
  }

  update(
    bbox: [number, number, number, number],
    label: string,
    confidence: number,
    appearanceHist: Float32Array | null = null,
  ): number {
    const wasOccludedFrames = this.timeSinceUpdate;
    const [bx, by, bw, bh] = bbox;
    const measX = bx + bw / 2;
    const measY = by + bh / 2;

    const dx = measX - this.x;
    const dy = measY - this.y;
    const dw = bw - this.w;
    const dh = bh - this.h;

    const alpha = 0.68;
    const beta = 0.35;

    this.x += alpha * dx;
    this.y += alpha * dy;
    this.w += alpha * dw;
    this.h += alpha * dh;

    this.vx += beta * dx;
    this.vy += beta * dy;
    this.vw += 0.2 * dw;
    this.vh += 0.2 * dh;

    this.label = label;
    this.confidence = confidence;
    this.timeSinceUpdate = 0;
    this.hits += 1;
    this.hitStreak += 1;

    if (appearanceHist) {
      this.features.push(appearanceHist);
      if (this.features.length > 12) {
        this.features.shift();
      }
    }

    this.history.push({ x: this.x, y: this.y });
    if (this.history.length > 34) {
      this.history.shift();
    }

    return wasOccludedFrames;
  }

  getStateBBox(): [number, number, number, number] {
    return [this.x - this.w / 2, this.y - this.h / 2, this.w, this.h];
  }

  getMeanAppearance(): Float32Array | null {
    if (this.features.length === 0) return null;
    const len = this.features[0].length;
    const avg = new Float32Array(len);
    for (const feat of this.features) {
      for (let i = 0; i < len; i++) {
        avg[i] += feat[i];
      }
    }
    let norm = 0;
    for (let i = 0; i < len; i++) {
      avg[i] /= this.features.length;
      norm += avg[i] * avg[i];
    }
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < len; i++) {
      avg[i] /= norm;
    }
    return avg;
  }
}

export class MultiObjectTracker {
  public tracks: KalmanBoxTracker[] = [];

  reset(): void {
    this.tracks = [];
    KalmanBoxTracker.resetIdCounter();
  }

  static computeIoU(
    boxA: [number, number, number, number],
    boxB: [number, number, number, number],
  ): number {
    const [ax, ay, aw, ah] = boxA;
    const [bx, by, bw, bh] = boxB;
    const xA = Math.max(ax, bx);
    const yA = Math.max(ay, by);
    const xB = Math.min(ax + aw, bx + bw);
    const yB = Math.min(ay + ah, by + bh);

    const interW = Math.max(0, xB - xA);
    const interH = Math.max(0, yB - yA);
    const interArea = interW * interH;
    const unionArea = aw * ah + bw * bh - interArea;
    return unionArea > 0 ? interArea / unionArea : 0;
  }

  static cosineSimilarity(vecA: Float32Array | null, vecB: Float32Array | null): number {
    if (!vecA || !vecB || vecA.length !== vecB.length) return 0.5;
    let dot = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
    }
    return Math.max(0, Math.min(1, dot));
  }

  static extractAppearanceHistogram(
    ctx: CanvasRenderingContext2D,
    bbox: [number, number, number, number],
    canvasW: number,
    canvasH: number,
  ): Float32Array | null {
    try {
      const x = Math.max(0, Math.floor(bbox[0]));
      const y = Math.max(0, Math.floor(bbox[1]));
      const w = Math.min(canvasW - x, Math.floor(bbox[2]));
      const h = Math.min(canvasH - y, Math.floor(bbox[3]));
      if (w < 4 || h < 4) return null;

      const cropX = Math.floor(x + w * 0.2);
      const cropY = Math.floor(y + h * 0.2);
      const cropW = Math.max(2, Math.floor(w * 0.6));
      const cropH = Math.max(2, Math.floor(h * 0.6));

      const imgData = ctx.getImageData(cropX, cropY, cropW, cropH).data;
      const hist = new Float32Array(24);
      const step = Math.max(4, Math.floor(imgData.length / 400) * 4);

      for (let i = 0; i < imgData.length; i += step) {
        const rBin = Math.min(7, imgData[i] >> 5);
        const gBin = Math.min(7, imgData[i + 1] >> 5);
        const bBin = Math.min(7, imgData[i + 2] >> 5);
        hist[rBin] += 1;
        hist[8 + gBin] += 1;
        hist[16 + bBin] += 1;
      }

      let norm = 0;
      for (let i = 0; i < 24; i++) {
        norm += hist[i] * hist[i];
      }
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < 24; i++) {
        hist[i] /= norm;
      }
      return hist;
    } catch {
      return null;
    }
  }

  update(
    detections: Detection[],
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    config: TrackerConfig,
  ): TrackerUpdateResult {
    const events: Array<Omit<MotEvent, 'id' | 'frame'>> = [];
    let newRecoveries = 0;
    let newTripwireIn = 0;
    let newTripwireOut = 0;

    const predictedBoxes = this.tracks.map((t) => t.predict());

    const detFeatures = detections.map((det) =>
      config.algorithm === 'DEEP_SORT'
        ? MultiObjectTracker.extractAppearanceHistogram(ctx, det.bbox, canvasW, canvasH)
        : null,
    );

    const pairs: Array<{ tIdx: number; dIdx: number; affinity: number; appSim: number | null }> = [];
    const lambda = config.appearanceWeight;

    for (let tIdx = 0; tIdx < this.tracks.length; tIdx++) {
      const track = this.tracks[tIdx];
      const trackHist = config.algorithm === 'DEEP_SORT' ? track.getMeanAppearance() : null;

      for (let dIdx = 0; dIdx < detections.length; dIdx++) {
        const det = detections[dIdx];
        if (track.label !== det.class) continue;

        const iou = MultiObjectTracker.computeIoU(predictedBoxes[tIdx], det.bbox);
        let affinity = iou;
        let appSim: number | null = null;

        if (config.algorithm === 'DEEP_SORT') {
          appSim = MultiObjectTracker.cosineSimilarity(trackHist, detFeatures[dIdx]);
          affinity = (1 - lambda) * iou + lambda * appSim;
          if (iou < config.iouThreshold * 0.45 && appSim < 0.8) continue;
        } else if (iou < config.iouThreshold) {
          continue;
        }

        if (affinity >= config.iouThreshold) {
          pairs.push({ tIdx, dIdx, affinity, appSim });
        }
      }
    }

    pairs.sort((a, b) => b.affinity - a.affinity);

    const matchedTracks = new Set<number>();
    const matchedDets = new Set<number>();

    for (const { tIdx, dIdx, appSim } of pairs) {
      if (!matchedTracks.has(tIdx) && !matchedDets.has(dIdx)) {
        matchedTracks.add(tIdx);
        matchedDets.add(dIdx);
        const det = detections[dIdx];
        const track = this.tracks[tIdx];
        const wasOccludedFrames = track.update(det.bbox, det.class, det.score, detFeatures[dIdx]);

        if (wasOccludedFrames >= 3) {
          newRecoveries += 1;
          const simText = appSim !== null ? ` (Re-ID cos: ${appSim.toFixed(2)})` : '';
          events.push({
            message: `ID #${track.id} (${track.label}) recovered after ${wasOccludedFrames}-frame occlusion${simText}`,
            tone: 'warning',
          });
        }
      }
    }

    for (let dIdx = 0; dIdx < detections.length; dIdx++) {
      if (!matchedDets.has(dIdx)) {
        const det = detections[dIdx];
        const newTrack = new KalmanBoxTracker(det.bbox, det.class, det.score, detFeatures[dIdx]);
        this.tracks.push(newTrack);
        events.push({
          message: `New track ID #${newTrack.id} initialized [${newTrack.label}]`,
          tone: 'success',
        });
      }
    }

    const tripwireX = canvasW * 0.5;
    for (const t of this.tracks) {
      if (t.timeSinceUpdate === 0 && !t.crossedTripwire) {
        if (t.prevX < tripwireX && t.x >= tripwireX) {
          t.crossedTripwire = true;
          newTripwireIn += 1;
          events.push({
            message: `Tripwire IN: ID #${t.id} (${t.label}) crossed eastbound`,
            tone: 'info',
          });
        } else if (t.prevX > tripwireX && t.x <= tripwireX) {
          t.crossedTripwire = true;
          newTripwireOut += 1;
          events.push({
            message: `Tripwire OUT: ID #${t.id} (${t.label}) crossed westbound`,
            tone: 'accent',
          });
        }
      }
    }

    this.tracks = this.tracks.filter((t) => t.timeSinceUpdate <= config.maxAge);

    return {
      tracks: this.tracks,
      events,
      newRecoveries,
      newTripwireIn,
      newTripwireOut,
    };
  }
}
