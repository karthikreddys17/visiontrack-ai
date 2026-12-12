export type SourceMode = 'SIMULATION' | 'WEBCAM' | 'FILE' | 'STOPPED';

export type DetectorPreset = 'yolov11-nano' | 'yolov11-medium' | 'faster-rcnn';

export type TrackingAlgorithm = 'SORT' | 'DEEP_SORT';

export type ClassFilter = 'all' | 'person' | 'car' | 'truck' | 'bus' | 'bicycle';

export interface Detection {
  bbox: [number, number, number, number];
  class: string;
  score: number;
}

export interface MotEvent {
  id: string;
  frame: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'accent';
}

export interface TrackSnapshot {
  id: number;
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
  occluded: boolean;
  speedPxPerSec: number;
}

export interface TelemetryFrameSnapshot {
  frame: number;
  timestamp: string;
  algorithm: TrackingAlgorithm;
  fps: number;
  activeTracks: Array<{
    id: number;
    class: string;
    confidence: number;
    bbox: number[];
    occluded: boolean;
  }>;
}

export interface StudioTelemetry {
  fps: number;
  latencyMs: number;
  frameCount: number;
  activeTracksCount: number;
  occlusionRecoveries: number;
  tripwireIn: number;
  tripwireOut: number;
  classCounts: {
    person: number;
    car: number;
    truckBus: number;
    bicycle: number;
  };
  tracks: TrackSnapshot[];
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}
