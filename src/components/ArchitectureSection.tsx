import { useState } from 'react';
import { ARCH_STAGES, MOT_COMPARISON_ROWS } from '../data/visionTrackData';

export function ArchitectureSection() {
  const [selectedStageIdx, setSelectedStageIdx] = useState(0);
  const stage = ARCH_STAGES[selectedStageIdx];

  return (
    <section className="bg-obsidian-grid min-h-[calc(100vh-3.5rem)] py-10 lg:py-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-10">
        {/* Header & Benchmark Strip */}
        <div className="space-y-6">
          <div className="max-w-3xl">
            <div className="text-xs font-mono font-medium text-cyan-400">
              System Architecture · Mathematical Foundations
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white mt-1.5 text-balance">
              5-Stage Detection &amp; Kalman Tracking Pipeline
            </h1>
            <p className="text-sm sm:text-base text-slate-400 mt-2 leading-relaxed">
              Inspect exact tensor shapes, state-space kinematics, and bipartite matching equations
              implemented across the live WebGL engine and Python reference stack.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/10 bg-[#11151e] border border-white/10 rounded-xl">
            <div className="p-4">
              <div className="text-xs text-slate-400">Edge Throughput</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                60 FPS
              </div>
              <div className="text-xs text-emerald-400 mt-0.5">WebGL / TensorRT</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">MOT17 Accuracy</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                78.0%
              </div>
              <div className="text-xs text-cyan-400 mt-0.5">MOTA Benchmark</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">ID Consistency</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                74.5%
              </div>
              <div className="text-xs text-indigo-400 mt-0.5">IDF1 Deep Re-ID</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Occlusion Buffer</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                30+ Frames
              </div>
              <div className="text-xs text-amber-400 mt-0.5">Kalman Coasting</div>
            </div>
          </div>
        </div>

        {/* 5-Stage Selector */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {ARCH_STAGES.map((item, idx) => {
              const isActive = idx === selectedStageIdx;
              return (
                <button
                  key={item.index}
                  type="button"
                  onClick={() => setSelectedStageIdx(idx)}
                  className={`p-4 rounded-xl text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'border border-cyan-500 bg-cyan-500/10'
                      : 'border border-white/10 bg-[#11151e] hover:bg-[#181e29]'
                  }`}
                >
                  <div
                    className={`text-xs font-mono font-bold ${
                      isActive ? 'text-cyan-400' : 'text-slate-300'
                    }`}
                  >
                    {item.index}. {item.shortTitle}
                  </div>
                  <div className="text-xs text-slate-400 mt-1.5">{item.shortDesc}</div>
                </button>
              );
            })}
          </div>

          <div className="bg-[#11151e] border border-white/10 rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="text-xs font-mono font-semibold text-cyan-400">{stage.badge}</div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                {stage.title}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">{stage.desc}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs font-mono text-cyan-300">
                {stage.tags.map((tag, i) => (
                  <span key={tag} className="inline-flex items-center gap-3">
                    <span>{tag}</span>
                    {i < stage.tags.length - 1 && (
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#090b10] border border-white/10 rounded-xl p-4 font-mono text-xs text-emerald-300 overflow-x-auto">
              <div className="text-slate-500 mb-2">Mathematical Formulation &amp; Contract</div>
              <pre className="leading-relaxed whitespace-pre">{stage.formula}</pre>
            </div>
          </div>
        </div>

        {/* MOT Algorithms Comparison Matrix */}
        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-white">
            Multi-Object Tracking (MOT) Algorithm Comparison
          </h2>
          <div className="overflow-x-auto border border-white/10 rounded-xl bg-[#11151e]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-300 font-medium bg-white/[0.02]">
                  <th className="py-3.5 px-4">Algorithm</th>
                  <th className="py-3.5 px-4">Motion Model</th>
                  <th className="py-3.5 px-4">Appearance Re-ID</th>
                  <th className="py-3.5 px-4">Occlusion Robustness</th>
                  <th className="py-3.5 px-4">Speed / Compute</th>
                  <th className="py-3.5 px-4">Recommended Use Case</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {MOT_COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.algorithm}
                    className={
                      row.recommended ? 'bg-cyan-500/[0.06] hover:bg-cyan-500/[0.09]' : 'hover:bg-white/[0.02]'
                    }
                  >
                    <td
                      className={`py-3.5 px-4 font-mono font-bold whitespace-nowrap ${
                        row.recommended ? 'text-cyan-400' : 'text-white'
                      }`}
                    >
                      {row.algorithm}
                      {row.recommended ? ' (Default)' : ''}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">{row.motionModel}</td>
                    <td
                      className={`py-3.5 px-4 font-medium ${
                        row.appearanceTone === 'success'
                          ? 'text-emerald-400'
                          : row.appearanceTone === 'danger'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {row.appearanceReId}
                    </td>
                    <td
                      className={`py-3.5 px-4 font-medium ${
                        row.occlusionTone === 'success' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {row.occlusionRobustness}
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono tabular-nums font-semibold whitespace-nowrap ${
                        row.speedTone === 'success'
                          ? 'text-emerald-400'
                          : row.speedTone === 'accent'
                            ? 'text-cyan-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {row.speedCompute}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400">{row.useCase}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
