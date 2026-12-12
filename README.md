# VisionTrack AI — Real-Time Multi-Object Detection & Tracking Platform

An interactive computer vision workbench and production reference implementation for **real-time multi-object detection and tracking (MOT)**. VisionTrack AI runs live neural object detection in the browser via **TensorFlow.js (`COCO-SSD`)** paired with an **8-state Kalman Filter** and **SORT / Deep SORT** tracking engine, alongside a runnable **Python + OpenCV + YOLOv11 / Faster R-CNN + Deep SORT** codebase.

---

## Key Features

- **Multi-Source Video Input**
  - **Traffic & Pedestrian Simulation**: Synthetic multi-lane urban scene featuring cars, trucks, buses, bicycles, pedestrians, and full-occlusion events (e.g., vehicles passing behind larger trucks) to benchmark occlusion recovery.
  - **Live Webcam Stream**: Real-time WebRTC (`getUserMedia`) camera ingestion with dedicated **Start Webcam** and **Stop Webcam** controls that immediately release camera hardware.
  - **Local Video Upload**: Frame-by-frame client-side inference on `.mp4`, `.webm`, and `.mov` video files.
- **Real-Time Neural Detection & Tracking**
  - Browser inference powered by **TensorFlow.js** (`@tensorflow-models/coco-ssd` on WebGL).
  - **8-State Kalman Filter** (`[cx, cy, w, h, vx, vy, vw, vh]`) for kinematic state prediction and multi-frame occlusion coasting.
  - Live toggle between **SORT** (Kalman + IoU Hungarian matching) and **Deep SORT** (Kalman + L2-normalized 24-bin RGB appearance cosine similarity Re-ID).
- **Interactive Telemetry & Hyperparameter Tuning**
  - Real-time tuning for Confidence Threshold, IoU / Affinity Threshold, Max Occlusion Age, Appearance Weight ($\lambda$), and Target Class Filters (`person`, `car`, `truck`, `bus`, `bicycle`).
  - Visual overlay toggles for **Motion Trails**, **Velocity Vectors**, **Kalman Coasting**, and **ROI Tripwire Line** (`IN / OUT` directional counting).
  - Live FPS, frame latency (ms), active track registry table, per-class distribution bars, and an association event stream.
  - One-click export for **JSON telemetry**, **CSV track coordinates**, and **annotated PNG frame snapshots**.
- **Architecture Explorer & Python Reference Codebase**
  - Interactive 5-stage pipeline explorer (`Video Ingestion` → `Object Detection` → `Kalman Prediction` → `Data Association` → `Track Lifecycle`) with mathematical formulations and MOT algorithm comparison matrix (`SORT`, `Deep SORT`, `ByteTrack`, `BoT-SORT`).
  - Built-in multi-file IDE viewer with copy and download support for `main_tracker.py`, `sort_from_scratch.py`, `requirements.txt`, and `README.md`.

---

## Tech Stack

- **Frontend Workbench**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **In-Browser ML**: `@tensorflow/tfjs`, `@tensorflow-models/coco-ssd`
- **Python Reference Stack**: OpenCV, Ultralytics YOLOv11, TorchVision Faster R-CNN, `deep-sort-realtime`, NumPy, SciPy

---

## Getting Started (Web Application)

### Prerequisites

- **Node.js** `>= 18`
- **npm** `>= 9`

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/visiontrack-ai.git
cd visiontrack-ai

# 2. Install dependencies
npm install

# 3. Start the development server (runs on http://localhost:3000)
npm run dev
```

### Build & Typecheck

```bash
# TypeScript lint check
npm run lint

# Production build
npm run build

# Preview production bundle
npm run preview
```

---

## Python & OpenCV Pipeline Setup

The **Python Code** tab inside the application includes the full Python source files (`main_tracker.py`, `sort_from_scratch.py`, and `requirements.txt`), which you can download directly from the UI to run locally with GPU/CUDA or CPU:

```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt

# Run on live primary webcam (YOLOv11 + Deep SORT)
python main_tracker.py --source 0 --detector yolo --weights yolo11n.pt

# Run on a local video file with Faster R-CNN and export annotated MP4
python main_tracker.py --source traffic_sample.mp4 --detector fasterrcnn --save tracked.mp4
```

---

## Project Structure

```text
├── index.html                        # HTML entry point & typography setup
├── package.json                      # Dependencies and npm scripts
├── vite.config.ts                    # Vite & Tailwind CSS configuration
└── src/
    ├── App.tsx                       # Root application shell & workspace view switcher
    ├── main.tsx                      # React DOM mount
    ├── index.css                     # Obsidian theme tokens & custom controls
    ├── types/
    │   └── vision.ts                 # Shared TypeScript types for detections & telemetry
    ├── engine/
    │   ├── tracker.ts                # 8-state KalmanBoxTracker & MultiObjectTracker (SORT / Deep SORT)
    │   └── simulator.ts              # Synthetic urban traffic & occlusion test environment
    ├── data/
    │   └── visionTrackData.ts        # 5-stage pipeline specs, MOT matrix & Python source files
    └── components/
        ├── Navbar.tsx                # Top navigation bar & webcam quick-toggle
        ├── TrackingStudio.tsx        # Live detection canvas, telemetry & hyperparameter inspector
        ├── ArchitectureSection.tsx   # Interactive 5-stage pipeline & MOT comparison matrix
        ├── PythonCodeSection.tsx     # Line-numbered Python IDE viewer with copy & download
        ├── RubricSection.tsx         # Engineering verification checklist
        └── ToastContainer.tsx        # Non-blocking notification toasts
```

---

## How SORT vs. Deep SORT Works in VisionTrack AI

1. **Detection**: Every frame produces bounding boxes `[x, y, w, h]` and confidence scores from either the synthetic detector, uploaded video, or live webcam feed via `COCO-SSD`.
2. **Prediction**: An **8-state Kalman Filter** predicts each existing track's position and velocity into the current frame.
3. **Association**:
   - **SORT** matches predicted boxes to detections purely via **Intersection-over-Union (IoU)**. When a target becomes fully occluded, IoU drops to zero and can cause an ID switch upon re-emergence.
   - **Deep SORT** extracts an **L2-normalized RGB appearance histogram** for each object and computes a weighted affinity score combining IoU and **cosine similarity**:
     $$\text{Affinity} = (1 - \lambda) \cdot \text{IoU} + \lambda \cdot \text{CosSim}(u, v)$$
     This preserves persistent object IDs even after multi-frame occlusions.

---

## License

Licensed under the Apache-2.0 License.
