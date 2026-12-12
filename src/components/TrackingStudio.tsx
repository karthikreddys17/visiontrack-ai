import { useCallback, useEffect, useRef, useState } from 'react';
import type * as CocoSsdModule from '@tensorflow-models/coco-ssd';
import {
  Camera,
  Download,
  FileSpreadsheet,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  Upload,
  VideoOff,
} from 'lucide-react';
import { SyntheticTrafficEnvironment } from '../engine/simulator';
import { getTrackColor, KalmanBoxTracker, MultiObjectTracker } from '../engine/tracker';
import type {
  ClassFilter,
  Detection,
  DetectorPreset,
  MotEvent,
  SourceMode,
  StudioTelemetry,
  TelemetryFrameSnapshot,
  TrackingAlgorithm,
} from '../types/vision';

interface TrackingStudioProps {
  onNotify: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
  webcamAction: { type: 'start' | 'stop'; nonce: number } | null;
  onWebcamStateChange: (active: boolean) => void;
}

const INITIAL_TELEMETRY: StudioTelemetry = {
  fps: 0,
  latencyMs: 0,
  frameCount: 0,
  activeTracksCount: 0,
  occlusionRecoveries: 0,
  tripwireIn: 0,
  tripwireOut: 0,
  classCounts: {
    person: 0,
    car: 0,
    truckBus: 0,
    bicycle: 0,
  },
  tracks: [],
};

const CLASS_FILTERS: Array<{ value: ClassFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'person', label: 'person' },
  { value: 'car', label: 'car' },
  { value: 'truck', label: 'truck' },
  { value: 'bus', label: 'bus' },
  { value: 'bicycle', label: 'bicycle' },
];

export function TrackingStudio({
  onNotify,
  webcamAction,
  onWebcamStateChange,
}: TrackingStudioProps) {
  const [modelStatus, setModelStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [sourceMode, setSourceMode] = useState<SourceMode>('SIMULATION');
  const [sourceFileLabel, setSourceFileLabel] = useState<string>('');
  const [detectorPreset, setDetectorPreset] = useState<DetectorPreset>('yolov11-nano');
  const [trackingAlgorithm, setTrackingAlgorithm] = useState<TrackingAlgorithm>('DEEP_SORT');
  const [isPaused, setIsPaused] = useState(false);

  const [confThreshold, setConfThreshold] = useState(0.45);
  const [iouThreshold, setIouThreshold] = useState(0.25);
  const [maxAge, setMaxAge] = useState(30);
  const [appearanceWeight, setAppearanceWeight] = useState(0.4);
  const [classFilter, setClassFilter] = useState<ClassFilter>('all');

  const [showTrails, setShowTrails] = useState(true);
  const [showVelocity, setShowVelocity] = useState(true);
  const [showCoasting, setShowCoasting] = useState(true);
  const [showTripwire, setShowTripwire] = useState(true);

  const [telemetry, setTelemetry] = useState<StudioTelemetry>(INITIAL_TELEMETRY);
  const [eventLog, setEventLog] = useState<MotEvent[]>([
    {
      id: 'init-0',
      frame: 0,
      message: 'Initialized 8-state Kalman Filter & Deep SORT appearance bank.',
      tone: 'info',
    },
  ]);

  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const modelRef = useRef<CocoSsdModule.ObjectDetection | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const fileObjectUrlRef = useRef<string | null>(null);
  const trackerRef = useRef(new MultiObjectTracker());
  const simulatorRef = useRef(new SyntheticTrafficEnvironment());
  const snapshotsRef = useRef<TelemetryFrameSnapshot[]>([]);

  const statsRef = useRef({
    fps: 0,
    latencyMs: 0,
    lastFrameTime: performance.now(),
    frameCount: 0,
    occlusionRecoveries: 0,
    tripwireIn: 0,
    tripwireOut: 0,
    lastDomUpdate: 0,
  });

  const configRef = useRef({
    sourceMode,
    detectorPreset,
    trackingAlgorithm,
    isPaused,
    confThreshold,
    iouThreshold,
    maxAge,
    appearanceWeight,
    classFilter,
    showTrails,
    showVelocity,
    showCoasting,
    showTripwire,
  });

  useEffect(() => {
    configRef.current = {
      sourceMode,
      detectorPreset,
      trackingAlgorithm,
      isPaused,
      confThreshold,
      iouThreshold,
      maxAge,
      appearanceWeight,
      classFilter,
      showTrails,
      showVelocity,
      showCoasting,
      showTripwire,
    };
  }, [
    sourceMode,
    detectorPreset,
    trackingAlgorithm,
    isPaused,
    confThreshold,
    iouThreshold,
    maxAge,
    appearanceWeight,
    classFilter,
    showTrails,
    showVelocity,
    showCoasting,
    showTripwire,
  ]);

  const appendEvents = useCallback(
    (items: Array<Omit<MotEvent, 'id' | 'frame'>>, frame: number) => {
      if (items.length === 0) return;
      setEventLog((prev) => {
        const mapped = items.map((item, idx) => ({
          ...item,
          frame,
          id: `${frame}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        }));
        return [...mapped.reverse(), ...prev].slice(0, 35);
      });
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    async function initDetector() {
      try {
        const tf = await import('@tensorflow/tfjs');
        const cocoSsd = await import('@tensorflow-models/coco-ssd');
        await tf.ready();
        const loadedModel = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
        if (cancelled) return;
        modelRef.current = loadedModel;
        setModelStatus('ready');
        onNotify('Pre-trained COCO-SSD object detector loaded on WebGL.', 'success');
      } catch {
        if (cancelled) return;
        setModelStatus('fallback');
      }
    }
    initDetector();
    return () => {
      cancelled = true;
    };
  }, [onNotify]);

  const stopCurrentMedia = useCallback(() => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((t) => t.stop());
      webcamStreamRef.current = null;
    }
    if (fileObjectUrlRef.current) {
      URL.revokeObjectURL(fileObjectUrlRef.current);
      fileObjectUrlRef.current = null;
    }
    const video = sourceVideoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
    }
  }, []);

  const resetTrackerState = useCallback(() => {
    trackerRef.current.reset();
    statsRef.current.occlusionRecoveries = 0;
    statsRef.current.tripwireIn = 0;
    statsRef.current.tripwireOut = 0;
    snapshotsRef.current = [];
  }, []);

  const startSimulationStream = useCallback(() => {
    stopCurrentMedia();
    setSourceMode('SIMULATION');
    setSourceFileLabel('');
    setIsPaused(false);
    resetTrackerState();
    simulatorRef.current.initAgents();
    appendEvents(
      [{ message: 'Switched input stream to Traffic & Pedestrian Simulation.', tone: 'info' }],
      statsRef.current.frameCount,
    );
  }, [appendEvents, resetTrackerState, stopCurrentMedia]);

  const startWebcamStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify('Webcam API is not supported in this browser.', 'error');
      return;
    }
    try {
      stopCurrentMedia();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'environment' },
        audio: false,
      });
      webcamStreamRef.current = stream;
      const video = sourceVideoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      setSourceMode('WEBCAM');
      setSourceFileLabel('');
      setIsPaused(false);
      resetTrackerState();
      appendEvents(
        [{ message: 'Connected live WebRTC camera stream.', tone: 'success' }],
        statsRef.current.frameCount,
      );
      onNotify('Live webcam connected. Running real-time neural detection.', 'success');
    } catch {
      onNotify('Webcam access declined or unavailable. Using Traffic Simulator.', 'warning');
      startSimulationStream();
    }
  }, [appendEvents, onNotify, resetTrackerState, startSimulationStream, stopCurrentMedia]);

  const stopWebcamStream = useCallback(() => {
    stopCurrentMedia();
    setSourceMode('STOPPED');
    setSourceFileLabel('');
    setIsPaused(false);
    resetTrackerState();
    statsRef.current.fps = 0;
    statsRef.current.latencyMs = 0;
    setTelemetry({ ...INITIAL_TELEMETRY, frameCount: statsRef.current.frameCount });
    const outCanvas = outputCanvasRef.current;
    if (outCanvas) {
      const ctx = outCanvas.getContext('2d');
      ctx?.clearRect(0, 0, outCanvas.width, outCanvas.height);
    }
    appendEvents(
      [{ message: 'Stopped webcam feed and released camera hardware.', tone: 'warning' }],
      statsRef.current.frameCount,
    );
    onNotify('Webcam stopped and camera released.', 'info');
  }, [appendEvents, onNotify, resetTrackerState, stopCurrentMedia]);

  useEffect(() => {
    onWebcamStateChange(sourceMode === 'WEBCAM');
  }, [onWebcamStateChange, sourceMode]);

  useEffect(() => {
    if (!webcamAction) return;
    if (webcamAction.type === 'start') {
      void startWebcamStream();
    } else {
      stopWebcamStream();
    }
  }, [webcamAction, startWebcamStream, stopWebcamStream]);

  const handleVideoUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      stopCurrentMedia();
      const url = URL.createObjectURL(file);
      fileObjectUrlRef.current = url;
      const video = sourceVideoRef.current;
      if (!video) return;
      video.src = url;
      video
        .play()
        .then(() => {
          setSourceMode('FILE');
          setSourceFileLabel(file.name);
          setIsPaused(false);
          resetTrackerState();
          appendEvents(
            [{ message: `Loaded video file: ${file.name}`, tone: 'accent' }],
            statsRef.current.frameCount,
          );
          onNotify(`Processing video file: ${file.name}`, 'success');
        })
        .catch(() => {
          onNotify('Could not play selected video file.', 'error');
        });
      event.target.value = '';
    },
    [appendEvents, onNotify, resetTrackerState, stopCurrentMedia],
  );

  const togglePause = () => {
    setIsPaused((prev) => {
      const next = !prev;
      const video = sourceVideoRef.current;
      if (video && (sourceMode === 'WEBCAM' || sourceMode === 'FILE')) {
        if (next) {
          video.pause();
        } else {
          void video.play();
        }
      }
      return next;
    });
  };

  const handleResetIDs = () => {
    resetTrackerState();
    appendEvents(
      [{ message: 'Reset Kalman Filter states and unique ID counter to #1.', tone: 'warning' }],
      statsRef.current.frameCount,
    );
    onNotify('Tracker IDs and counters reset to #1.', 'warning');
  };

  const handleDetectorPresetChange = (preset: DetectorPreset) => {
    setDetectorPreset(preset);
    if (preset === 'faster-rcnn') {
      setConfThreshold(0.6);
    } else if (preset === 'yolov11-medium') {
      setConfThreshold(0.5);
    } else {
      setConfThreshold(0.45);
    }
    onNotify(`Detector preset set to ${preset.toUpperCase()}.`, 'info');
  };

  const handleAlgorithmChange = (algo: TrackingAlgorithm) => {
    setTrackingAlgorithm(algo);
    if (algo === 'SORT') {
      appendEvents(
        [{ message: 'Switched tracker mode to SORT (Kalman + IoU).', tone: 'info' }],
        statsRef.current.frameCount,
      );
      onNotify('Tracker switched to SORT (Kalman + IoU Matrix).', 'info');
    } else {
      appendEvents(
        [{ message: 'Switched tracker mode to Deep SORT (Kalman + RGB Re-ID).', tone: 'info' }],
        statsRef.current.frameCount,
      );
      onNotify('Tracker switched to Deep SORT (Kalman + RGB Appearance Re-ID).', 'info');
    }
  };

  const downloadTextFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportTelemetryJSON = () => {
    const payload = {
      platform: 'VisionTrack AI',
      exportedAt: new Date().toISOString(),
      summary: {
        trackingAlgorithm,
        detectorPreset,
        totalUniqueIDs: KalmanBoxTracker.getTotalUniqueIds(),
        occlusionRecoveries: statsRef.current.occlusionRecoveries,
        tripwireCrossings: {
          in: statsRef.current.tripwireIn,
          out: statsRef.current.tripwireOut,
        },
      },
      snapshots: snapshotsRef.current,
    };
    downloadTextFile(
      `visiontrack_telemetry_${Date.now()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    onNotify('Tracking telemetry exported as JSON.', 'success');
  };

  const exportTelemetryCSV = () => {
    const rows = ['frame,timestamp,track_id,class,confidence,x,y,w,h,occluded'];
    for (const snap of snapshotsRef.current) {
      for (const t of snap.activeTracks) {
        rows.push(
          `${snap.frame},${snap.timestamp},${t.id},${t.class},${t.confidence},${t.bbox.join(',')},${t.occluded}`,
        );
      }
    }
    downloadTextFile(`visiontrack_tracks_${Date.now()}.csv`, rows.join('\n'), 'text/csv');
    onNotify('Track coordinates exported as CSV.', 'success');
  };

  const captureAnnotatedFrame = () => {
    const canvas = outputCanvasRef.current;
    if (!canvas) return;
    try {
      const a = document.createElement('a');
      a.download = `visiontrack_frame_${Date.now()}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      onNotify('Annotated detection frame saved as PNG.', 'success');
    } catch {
      onNotify('Unable to export canvas frame.', 'error');
    }
  };

  useEffect(() => {
    let rafId = 0;
    let disposed = false;

    const renderAnnotatedCanvas = (
      srcCanvas: HTMLCanvasElement,
      tracks: KalmanBoxTracker[],
      width: number,
      height: number,
    ) => {
      const outCanvas = outputCanvasRef.current;
      if (!outCanvas) return;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return;

      if (outCanvas.width !== width || outCanvas.height !== height) {
        outCanvas.width = width;
        outCanvas.height = height;
      }

      const cfg = configRef.current;
      outCtx.clearRect(0, 0, width, height);
      outCtx.drawImage(srcCanvas, 0, 0, width, height);

      if (cfg.showTripwire) {
        const tx = width * 0.5;
        outCtx.save();
        outCtx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
        outCtx.lineWidth = 2;
        outCtx.setLineDash([8, 6]);
        outCtx.beginPath();
        outCtx.moveTo(tx, 36);
        outCtx.lineTo(tx, height - 24);
        outCtx.stroke();
        outCtx.setLineDash([]);

        outCtx.fillStyle = 'rgba(244, 63, 94, 0.9)';
        outCtx.beginPath();
        outCtx.roundRect(tx - 58, 38, 116, 20, 5);
        outCtx.fill();
        outCtx.fillStyle = '#ffffff';
        outCtx.font = 'bold 10px "JetBrains Mono", monospace';
        const totalCrossings = statsRef.current.tripwireIn + statsRef.current.tripwireOut;
        outCtx.fillText(`TRIPWIRE: ${totalCrossings}`, tx - 44, 51);
        outCtx.restore();
      }

      for (const track of tracks) {
        const isOccluded = track.timeSinceUpdate > 0;
        if (isOccluded && !cfg.showCoasting) continue;

        const [x, y, w, h] = track.getStateBBox();
        const color = isOccluded ? '#fbbf24' : getTrackColor(track.id);

        if (cfg.showTrails && track.history.length > 1) {
          outCtx.save();
          outCtx.beginPath();
          outCtx.moveTo(track.history[0].x, track.history[0].y);
          for (let i = 1; i < track.history.length; i++) {
            outCtx.lineTo(track.history[i].x, track.history[i].y);
          }
          outCtx.strokeStyle = color;
          outCtx.lineWidth = 2.5;
          outCtx.globalAlpha = isOccluded ? 0.45 : 0.85;
          outCtx.stroke();
          outCtx.restore();
        }

        outCtx.save();
        outCtx.strokeStyle = color;
        outCtx.lineWidth = isOccluded ? 1.5 : 2;
        if (isOccluded) outCtx.setLineDash([6, 4]);
        outCtx.strokeRect(x, y, w, h);

        outCtx.fillStyle = color;
        outCtx.globalAlpha = isOccluded ? 0.05 : 0.12;
        outCtx.fillRect(x, y, w, h);
        outCtx.restore();

        const bLen = Math.min(14, w * 0.22, h * 0.22);
        outCtx.save();
        outCtx.strokeStyle = color;
        outCtx.lineWidth = 3.5;
        outCtx.beginPath();
        outCtx.moveTo(x, y + bLen);
        outCtx.lineTo(x, y);
        outCtx.lineTo(x + bLen, y);
        outCtx.moveTo(x + w - bLen, y);
        outCtx.lineTo(x + w, y);
        outCtx.lineTo(x + w, y + bLen);
        outCtx.moveTo(x, y + h - bLen);
        outCtx.lineTo(x, y + h);
        outCtx.lineTo(x + bLen, y + h);
        outCtx.moveTo(x + w - bLen, y + h);
        outCtx.lineTo(x + w, y + h);
        outCtx.lineTo(x + w, y + h - bLen);
        outCtx.stroke();
        outCtx.restore();

        if (cfg.showVelocity && Math.hypot(track.vx, track.vy) > 0.35) {
          outCtx.save();
          outCtx.strokeStyle = '#34d399';
          outCtx.lineWidth = 2;
          outCtx.beginPath();
          outCtx.moveTo(track.x, track.y);
          outCtx.lineTo(track.x + track.vx * 11, track.y + track.vy * 11);
          outCtx.stroke();
          outCtx.restore();
        }

        const confPct = Math.round(track.confidence * 100);
        const stateTag = isOccluded ? ' [COAST]' : '';
        const labelText = `ID #${track.id} | ${track.label} (${confPct}%)${stateTag}`;

        outCtx.font = '700 11px "JetBrains Mono", monospace';
        const tw = outCtx.measureText(labelText).width;
        const pillW = tw + 12;
        const pillH = 20;
        const pillX = Math.max(0, Math.min(width - pillW, x));
        const pillY = y - pillH - 2 >= 0 ? y - pillH - 2 : y + 2;

        outCtx.fillStyle = color;
        outCtx.beginPath();
        outCtx.roundRect(pillX, pillY, pillW, pillH, 5);
        outCtx.fill();

        outCtx.fillStyle = '#090d16';
        outCtx.fillText(labelText, pillX + 6, pillY + 14);
      }
    };

    const tick = async () => {
      if (disposed) return;
      const cfg = configRef.current;

      if (!cfg.isPaused && cfg.sourceMode !== 'STOPPED') {
        const bufferCanvas = bufferCanvasRef.current;
        const bufCtx = bufferCanvas?.getContext('2d', { willReadFrequently: true });
        const video = sourceVideoRef.current;

        if (bufferCanvas && bufCtx) {
          statsRef.current.frameCount += 1;
          const frameStart = performance.now();
          let frameWidth = 960;
          let frameHeight = 540;
          let rawDetections: Detection[] = [];

          if (cfg.sourceMode === 'SIMULATION') {
            frameWidth = simulatorRef.current.width;
            frameHeight = simulatorRef.current.height;
            if (bufferCanvas.width !== frameWidth || bufferCanvas.height !== frameHeight) {
              bufferCanvas.width = frameWidth;
              bufferCanvas.height = frameHeight;
            }
            rawDetections = simulatorRef.current.stepAndRender(bufCtx, cfg.detectorPreset);
          } else if (video && video.readyState >= 2) {
            frameWidth = video.videoWidth || 960;
            frameHeight = video.videoHeight || 540;
            if (bufferCanvas.width !== frameWidth || bufferCanvas.height !== frameHeight) {
              bufferCanvas.width = frameWidth;
              bufferCanvas.height = frameHeight;
            }
            bufCtx.drawImage(video, 0, 0, frameWidth, frameHeight);

            if (modelRef.current) {
              const predictions = await modelRef.current.detect(bufferCanvas, 20, cfg.confThreshold);
              rawDetections = predictions.map((p) => ({
                bbox: p.bbox,
                class: p.class,
                score: p.score,
              }));
            }
          }

          if (disposed) return;

          const filteredDetections = rawDetections.filter((d) => {
            if (d.score < cfg.confThreshold) return false;
            if (cfg.classFilter !== 'all') {
              if (cfg.classFilter === 'truck' && (d.class === 'truck' || d.class === 'bus')) {
                return true;
              }
              return d.class === cfg.classFilter;
            }
            return true;
          });

          const updateResult = trackerRef.current.update(
            filteredDetections,
            bufCtx,
            frameWidth,
            frameHeight,
            {
              algorithm: cfg.trackingAlgorithm,
              iouThreshold: cfg.iouThreshold,
              maxAge: cfg.maxAge,
              appearanceWeight: cfg.appearanceWeight,
            },
          );

          statsRef.current.occlusionRecoveries += updateResult.newRecoveries;
          statsRef.current.tripwireIn += updateResult.newTripwireIn;
          statsRef.current.tripwireOut += updateResult.newTripwireOut;

          if (updateResult.events.length > 0) {
            appendEvents(updateResult.events, statsRef.current.frameCount);
          }

          renderAnnotatedCanvas(bufferCanvas, updateResult.tracks, frameWidth, frameHeight);

          const frameEnd = performance.now();
          const instantLatency = frameEnd - frameStart;
          const instantFps = 1000 / Math.max(frameEnd - statsRef.current.lastFrameTime, 1);
          statsRef.current.lastFrameTime = frameEnd;
          statsRef.current.latencyMs = statsRef.current.latencyMs * 0.85 + instantLatency * 0.15;
          statsRef.current.fps = statsRef.current.fps * 0.85 + instantFps * 0.15;

          const visibleTracks = updateResult.tracks.filter(
            (t) => t.timeSinceUpdate === 0 || cfg.showCoasting,
          );

          if (statsRef.current.frameCount % 30 === 0 && visibleTracks.length > 0) {
            snapshotsRef.current.push({
              frame: statsRef.current.frameCount,
              timestamp: new Date().toISOString(),
              algorithm: cfg.trackingAlgorithm,
              fps: Number(statsRef.current.fps.toFixed(1)),
              activeTracks: visibleTracks.map((t) => ({
                id: t.id,
                class: t.label,
                confidence: Number(t.confidence.toFixed(3)),
                bbox: t.getStateBBox().map((v) => Math.round(v)),
                occluded: t.timeSinceUpdate > 0,
              })),
            });
            if (snapshotsRef.current.length > 200) snapshotsRef.current.shift();
          }

          if (frameEnd - statsRef.current.lastDomUpdate >= 160) {
            statsRef.current.lastDomUpdate = frameEnd;
            let person = 0;
            let car = 0;
            let truckBus = 0;
            let bicycle = 0;
            for (const t of visibleTracks) {
              if (t.label === 'person') person += 1;
              else if (t.label === 'car') car += 1;
              else if (t.label === 'truck' || t.label === 'bus') truckBus += 1;
              else if (t.label === 'bicycle') bicycle += 1;
            }

            setTelemetry({
              fps: statsRef.current.fps,
              latencyMs: Math.round(statsRef.current.latencyMs),
              frameCount: statsRef.current.frameCount,
              activeTracksCount: visibleTracks.length,
              occlusionRecoveries: statsRef.current.occlusionRecoveries,
              tripwireIn: statsRef.current.tripwireIn,
              tripwireOut: statsRef.current.tripwireOut,
              classCounts: { person, car, truckBus, bicycle },
              tracks: visibleTracks.map((t) => ({
                id: t.id,
                label: t.label,
                confidence: t.confidence,
                bbox: t.getStateBBox(),
                occluded: t.timeSinceUpdate > 0,
                speedPxPerSec: Math.round(Math.hypot(t.vx, t.vy) * 30),
              })),
            });
          }
        }
      }

      if (!disposed) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      stopCurrentMedia();
    };
  }, [appendEvents, stopCurrentMedia]);

  const sourceHudText =
    sourceMode === 'SIMULATION'
      ? 'Traffic & Pedestrian Sim'
      : sourceMode === 'WEBCAM'
        ? 'Live Webcam Feed'
        : sourceMode === 'STOPPED'
          ? 'Camera Standby'
          : `File: ${sourceFileLabel.slice(0, 24)}`;

  const trackerHudText =
    trackingAlgorithm === 'DEEP_SORT' ? 'Deep SORT (Kalman + Re-ID)' : 'SORT (Kalman + IoU)';

  const modelStatusLabel =
    modelStatus === 'ready'
      ? 'COCO-SSD WebGL Ready'
      : modelStatus === 'loading'
        ? 'Loading TF.js Weights'
        : 'Simulator Engine Active';

  const totalClassVisible = Math.max(
    1,
    telemetry.classCounts.person +
      telemetry.classCounts.car +
      telemetry.classCounts.truckBus +
      telemetry.classCounts.bicycle,
  );

  return (
    <section className="bg-obsidian-grid min-h-[calc(100vh-3.5rem)] py-5 lg:py-6">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-4">
        {/* Compact Command Strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center p-1 rounded-xl bg-[#11151e] border border-white/10">
              <button
                type="button"
                onClick={startSimulationStream}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sourceMode === 'SIMULATION'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Traffic Sim</span>
              </button>

              <button
                type="button"
                onClick={sourceMode === 'WEBCAM' ? stopWebcamStream : startWebcamStream}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sourceMode === 'WEBCAM'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Webcam</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sourceMode === 'FILE'
                    ? 'bg-indigo-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Video</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                className="hidden"
                onChange={handleVideoUpload}
              />
            </div>

            <div className="flex items-center gap-2">
              {sourceMode === 'WEBCAM' && (
                <button
                  type="button"
                  onClick={stopWebcamStream}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <VideoOff className="w-3.5 h-3.5" />
                  <span>Stop Webcam</span>
                </button>
              )}
              <button
                type="button"
                onClick={togglePause}
                disabled={sourceMode === 'STOPPED'}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-[#11151e] hover:bg-[#181e29] disabled:opacity-40 disabled:pointer-events-none text-slate-200 border border-white/10 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isPaused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={handleResetIDs}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-[#11151e] hover:bg-[#181e29] text-amber-300 border border-white/10 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset IDs</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
            <div className="flex items-center gap-2 text-xs font-mono">
              <span
                className={
                  modelStatus === 'ready'
                    ? 'text-emerald-400'
                    : modelStatus === 'loading'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }
              >
                {modelStatusLabel}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400 tabular-nums">Frame {telemetry.frameCount}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={exportTelemetryJSON}
                className="px-3 py-1.5 rounded-lg bg-[#11151e] hover:bg-[#181e29] text-slate-200 border border-white/10 text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={exportTelemetryCSV}
                className="px-3 py-1.5 rounded-lg bg-[#11151e] hover:bg-[#181e29] text-slate-200 border border-white/10 text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={captureAnnotatedFrame}
                className="px-3 py-1.5 rounded-lg bg-[#11151e] hover:bg-[#181e29] text-slate-200 border border-white/10 text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-slate-300" />
                <span>Snapshot</span>
              </button>
            </div>
          </div>
        </div>

        {/* 12-Column Optical Workbench */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 8 Columns: Viewport + Divided Telemetry Bar + Class Distribution & Event Log */}
          <div className="xl:col-span-8 space-y-4">
            {/* 16:9 Cinema Detection Canvas */}
            <div className="relative w-full aspect-video bg-black rounded-xl border border-white/10 overflow-hidden shadow-2xl flex items-center justify-center">
              <video ref={sourceVideoRef} className="hidden" playsInline muted loop />
              <canvas ref={bufferCanvasRef} className="hidden" />
              <canvas ref={outputCanvasRef} className="w-full h-full object-contain block" />

              {/* Top-Left Live Stream HUD */}
              <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 pointer-events-none">
                <div className="px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/10 text-[11px] font-mono flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sourceMode === 'STOPPED'
                        ? 'bg-slate-500'
                        : isPaused
                          ? 'bg-amber-400'
                          : 'bg-rose-500 animate-pulse'
                    }`}
                  />
                  <span className="text-slate-100 font-medium">{sourceHudText}</span>
                </div>
                <div className="px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/10 text-[11px] font-mono text-cyan-300">
                  {trackerHudText}
                </div>
              </div>

              {sourceMode === 'STOPPED' && (
                <div className="absolute inset-0 bg-[#090b10]/90 flex flex-col items-center justify-center p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300">
                    <VideoOff className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-white">
                      Webcam Feed Stopped
                    </h3>
                    <p className="text-xs text-slate-400 max-w-xs">
                      Camera hardware has been released. Restart the webcam or switch back to the
                      traffic simulation.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={startWebcamStream}
                      className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Restart Webcam</span>
                    </button>
                    <button
                      type="button"
                      onClick={startSimulationStream}
                      className="px-4 py-2 rounded-lg bg-[#11151e] hover:bg-[#181e29] text-slate-200 border border-white/10 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Run Traffic Sim</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Top-Right Performance Readout */}
              <div className="absolute top-3 right-3 pointer-events-none">
                <div className="px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/10 text-[11px] font-mono tabular-nums text-emerald-400 font-semibold">
                  {Math.round(telemetry.fps)} FPS · {telemetry.latencyMs} ms
                </div>
              </div>

              {/* Bottom-Left Overlay Legend */}
              <div className="absolute bottom-3 left-3 hidden sm:flex items-center gap-3 px-3 py-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/10 text-[11px] font-mono text-slate-300 pointer-events-none">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-sky-400" />
                  Confirmed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-amber-400" />
                  Kalman Coasting
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-rose-400" />
                  Tripwire
                </span>
              </div>
            </div>

            {/* Unified 5-Cell Divided Telemetry Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/10 bg-[#11151e] border border-white/10 rounded-xl">
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Pipeline Speed</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-xl font-bold font-mono tabular-nums text-emerald-400">
                    {telemetry.fps.toFixed(1)}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">FPS</span>
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Frame Latency</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-xl font-bold font-mono tabular-nums text-cyan-400">
                    {telemetry.latencyMs}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">ms</span>
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Active Tracks</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-xl font-bold font-mono tabular-nums text-white">
                    {telemetry.activeTracksCount}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">live</span>
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Occlusion Re-IDs</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-xl font-bold font-mono tabular-nums text-amber-400">
                    {telemetry.occlusionRecoveries}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">recovered</span>
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 p-3.5">
                <div className="text-[11px] text-slate-400">Tripwire Crossings</div>
                <div className="mt-1 flex items-baseline justify-between gap-1">
                  <span className="text-xl font-bold font-mono tabular-nums text-rose-400">
                    {telemetry.tripwireIn + telemetry.tripwireOut}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono tabular-nums whitespace-nowrap">
                    {telemetry.tripwireIn} IN / {telemetry.tripwireOut} OUT
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Row: Class Distribution & Live Event Stream */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 bg-[#11151e] border border-white/10 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-200">Per-Class Distribution</h3>
                  <span className="text-[11px] font-mono text-slate-500">COCO Labels</span>
                </div>
                <div className="space-y-2.5 text-xs font-mono">
                  {[
                    { label: 'person', count: telemetry.classCounts.person, barColor: 'bg-cyan-400' },
                    { label: 'car', count: telemetry.classCounts.car, barColor: 'bg-emerald-400' },
                    { label: 'truck / bus', count: telemetry.classCounts.truckBus, barColor: 'bg-amber-400' },
                    { label: 'bicycle', count: telemetry.classCounts.bicycle, barColor: 'bg-indigo-400' },
                  ].map((item) => {
                    const pct = Math.min(100, Math.round((item.count / totalClassVisible) * 100));
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300">{item.label}</span>
                          <span className="tabular-nums text-slate-100 font-semibold">{item.count}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${item.barColor}`}
                            style={{ width: `${item.count === 0 ? 0 : Math.max(8, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-7 bg-[#11151e] border border-white/10 rounded-xl p-4 flex flex-col">
                <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Association Event Stream
                  </span>
                  <button
                    type="button"
                    onClick={() => setEventLog([])}
                    className="text-[11px] font-mono text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex-1 max-h-[132px] overflow-y-auto space-y-1 text-[11px] font-mono pr-1">
                  {eventLog.length === 0 ? (
                    <div className="text-slate-500">Event log cleared. Tracking continues...</div>
                  ) : (
                    eventLog.map((ev) => (
                      <div
                        key={ev.id}
                        className={
                          ev.tone === 'success'
                            ? 'text-emerald-300'
                            : ev.tone === 'warning'
                              ? 'text-amber-300'
                              : ev.tone === 'accent'
                                ? 'text-indigo-300'
                                : 'text-cyan-300'
                        }
                      >
                        <span className="text-slate-500">[{ev.frame}]</span> {ev.message}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right 4 Columns: Unified Obsidian Inspector */}
          <aside className="xl:col-span-4 bg-[#11151e] border border-white/10 rounded-xl divide-y divide-white/10">
            {/* Section A: Detector & Tracker Hyperparameters */}
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-white">
                  Tracker &amp; Detector Inspector
                </h2>
                <span className="text-[11px] font-mono text-cyan-400">Live Tuning</span>
              </div>

              <div>
                <label
                  htmlFor="detector-select"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Detector Preset
                </label>
                <select
                  id="detector-select"
                  value={detectorPreset}
                  onChange={(e) => handleDetectorPresetChange(e.target.value as DetectorPreset)}
                  className="w-full bg-[#090b10] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                >
                  <option value="yolov11-nano">YOLOv11-Nano / COCO-SSD (60 FPS)</option>
                  <option value="yolov11-medium">YOLOv11-Medium (Balanced)</option>
                  <option value="faster-rcnn">Faster R-CNN ResNet50-FPN</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  Tracking Algorithm
                </span>
                <div className="grid grid-cols-2 p-1 rounded-lg bg-[#090b10] border border-white/10 gap-1">
                  <button
                    type="button"
                    onClick={() => handleAlgorithmChange('SORT')}
                    className={`py-2 px-3 rounded-md text-left transition-colors cursor-pointer ${
                      trackingAlgorithm === 'SORT'
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">SORT</div>
                    <div className="text-[10px] opacity-80">Kalman + IoU</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAlgorithmChange('DEEP_SORT')}
                    className={`py-2 px-3 rounded-md text-left transition-colors cursor-pointer ${
                      trackingAlgorithm === 'DEEP_SORT'
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">Deep SORT</div>
                    <div className="text-[10px] opacity-80">Kalman + RGB Re-ID</div>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="slider-conf" className="text-slate-300">
                      Confidence Threshold
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-cyan-400">
                      {confThreshold.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="slider-conf"
                    type="range"
                    min={0.15}
                    max={0.9}
                    step={0.05}
                    value={confThreshold}
                    onChange={(e) => setConfThreshold(parseFloat(e.target.value))}
                    className="w-full vt-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="slider-iou" className="text-slate-300">
                      IoU / Affinity Threshold
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-cyan-400">
                      {iouThreshold.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="slider-iou"
                    type="range"
                    min={0.1}
                    max={0.8}
                    step={0.05}
                    value={iouThreshold}
                    onChange={(e) => setIouThreshold(parseFloat(e.target.value))}
                    className="w-full vt-slider"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="slider-maxage" className="text-slate-300">
                      Max Occlusion Age (Frames)
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-cyan-400">
                      {maxAge}
                    </span>
                  </div>
                  <input
                    id="slider-maxage"
                    type="range"
                    min={5}
                    max={90}
                    step={5}
                    value={maxAge}
                    onChange={(e) => setMaxAge(parseInt(e.target.value, 10))}
                    className="w-full vt-slider"
                  />
                </div>

                <div
                  className={
                    trackingAlgorithm === 'SORT' ? 'opacity-35 pointer-events-none' : undefined
                  }
                >
                  <div className="flex justify-between text-xs mb-1">
                    <label htmlFor="slider-lambda" className="text-slate-300">
                      Appearance Weight &lambda;
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-indigo-300">
                      {appearanceWeight.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="slider-lambda"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={appearanceWeight}
                    disabled={trackingAlgorithm === 'SORT'}
                    onChange={(e) => setAppearanceWeight(parseFloat(e.target.value))}
                    className="w-full vt-slider"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showTrails}
                    onChange={(e) => setShowTrails(e.target.checked)}
                    className="rounded border-white/20 bg-[#090b10] accent-cyan-500"
                  />
                  <span>Motion Trails</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showVelocity}
                    onChange={(e) => setShowVelocity(e.target.checked)}
                    className="rounded border-white/20 bg-[#090b10] accent-cyan-500"
                  />
                  <span>Velocity Vectors</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showCoasting}
                    onChange={(e) => setShowCoasting(e.target.checked)}
                    className="rounded border-white/20 bg-[#090b10] accent-cyan-500"
                  />
                  <span>Occluded Coasting</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showTripwire}
                    onChange={(e) => setShowTripwire(e.target.checked)}
                    className="rounded border-white/20 bg-[#090b10] accent-cyan-500"
                  />
                  <span>ROI Tripwire</span>
                </label>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  Target Class Filter
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CLASS_FILTERS.map((cf) => {
                    const active = classFilter === cf.value;
                    return (
                      <button
                        key={cf.value}
                        type="button"
                        onClick={() => setClassFilter(cf.value)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'font-semibold bg-cyan-500 text-slate-950'
                            : 'bg-[#090b10] text-slate-300 border border-white/10 hover:text-white'
                        }`}
                      >
                        {cf.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section B: Active Track Registry */}
            <div className="p-4 sm:p-5 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-200">Active Track Registry</h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {telemetry.tracks.length} Objects
                </span>
              </div>

              <div className="overflow-x-auto max-h-[210px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-mono text-slate-400">
                      <th className="py-2 pr-2 font-medium">ID</th>
                      <th className="py-2 px-2 font-medium">Class</th>
                      <th className="py-2 px-2 font-medium">Conf</th>
                      <th className="py-2 px-2 font-medium">State</th>
                      <th className="py-2 pl-2 text-right font-medium">Speed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs font-mono tabular-nums">
                    {telemetry.tracks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No objects matching current filter or threshold.
                        </td>
                      </tr>
                    ) : (
                      telemetry.tracks.map((t) => {
                        const color = getTrackColor(t.id);
                        return (
                          <tr key={t.id} className="hover:bg-white/[0.03] transition-colors">
                            <td className="py-2 pr-2 font-bold" style={{ color }}>
                              #{t.id}
                            </td>
                            <td className="py-2 px-2 text-slate-200">{t.label}</td>
                            <td className="py-2 px-2 text-slate-400">
                              {Math.round(t.confidence * 100)}%
                            </td>
                            <td className="py-2 px-2">
                              {t.occluded ? (
                                <span className="text-amber-400 font-semibold text-[11px]">
                                  COASTING
                                </span>
                              ) : (
                                <span className="text-emerald-400 font-semibold text-[11px]">
                                  CONFIRMED
                                </span>
                              )}
                            </td>
                            <td className="py-2 pl-2 text-right text-slate-400">
                              {t.speedPxPerSec} px/s
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
