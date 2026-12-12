/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { ArchitectureSection } from './components/ArchitectureSection';
import { Navbar, type WorkspaceView } from './components/Navbar';
import { PythonCodeSection } from './components/PythonCodeSection';
import { RubricSection } from './components/RubricSection';
import { ToastContainer } from './components/ToastContainer';
import { TrackingStudio } from './components/TrackingStudio';
import type { ToastItem } from './types/vision';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [webcamAction, setWebcamAction] = useState<{ type: 'start' | 'stop'; nonce: number } | null>(
    null,
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const handleNotify = useCallback(
    (message: string, type: ToastItem['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    [],
  );

  const handleWebcamHeaderAction = () => {
    setActiveView('studio');
    setWebcamAction((prev) => ({
      type: isWebcamActive ? 'stop' : 'start',
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090b10] text-slate-100">
      <Navbar
        activeView={activeView}
        isWebcamActive={isWebcamActive}
        onSelectView={setActiveView}
        onPrimaryAction={handleWebcamHeaderAction}
      />
      <ToastContainer toasts={toasts} />

      <main className="flex-1">
        <div className={activeView === 'studio' ? 'block' : 'hidden'}>
          <TrackingStudio
            onNotify={handleNotify}
            webcamAction={webcamAction}
            onWebcamStateChange={setIsWebcamActive}
          />
        </div>
        {activeView === 'architecture' && <ArchitectureSection />}
        {activeView === 'code' && <PythonCodeSection onNotify={handleNotify} />}
        {activeView === 'rubric' && <RubricSection />}
      </main>

      <footer className="bg-[#090b10] text-slate-500 py-6 border-t border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-slate-200">
              VisionTrack <span className="text-cyan-400">AI</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Multi-Object Detection &amp; Kalman / Deep SORT Platform</span>
          </div>
          <div className="font-mono text-[11px] text-slate-500">
            TensorFlow.js · WebGL · Kalman Kinematics · OpenCV + YOLOv11
          </div>
        </div>
      </footer>
    </div>
  );
}
