import { useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { PYTHON_FILES, type PythonFileKey } from '../data/visionTrackData';

interface PythonCodeSectionProps {
  onNotify: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const FILE_TABS: PythonFileKey[] = [
  'main_tracker.py',
  'sort_from_scratch.py',
  'requirements.txt',
  'README.md',
];

export function PythonCodeSection({ onNotify }: PythonCodeSectionProps) {
  const [activeFile, setActiveFile] = useState<PythonFileKey>('main_tracker.py');
  const currentFile = PYTHON_FILES[activeFile];
  const codeLines = currentFile.code.split('\n');

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentFile.code);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = currentFile.code;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      onNotify(`Copied ${activeFile} to clipboard.`, 'success');
    } catch {
      onNotify('Clipboard copy failed. Please select and copy manually.', 'error');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([currentFile.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeFile;
    link.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${activeFile}.`, 'success');
  };

  return (
    <section className="bg-obsidian-grid min-h-[calc(100vh-3.5rem)] py-10 lg:py-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-medium text-cyan-400">
              Production Python Stack
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white mt-1.5 text-balance">
              OpenCV + YOLOv11 / Faster R-CNN + Deep SORT
            </h1>
            <p className="text-sm text-slate-400 mt-1.5 max-w-3xl leading-relaxed">
              Runnable Python source files featuring the{' '}
              <code className="text-cyan-300 font-mono">Ultralytics + DeepSort</code> pipeline and
              a from-scratch <code className="text-cyan-300 font-mono">NumPy + SciPy</code> SORT
              implementation.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy File</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 rounded-lg bg-[#11151e] hover:bg-[#181e29] text-slate-200 border border-white/10 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              <span>Download</span>
            </button>
          </div>
        </div>

        {/* IDE Multi-File Container with Line Numbers */}
        <div className="bg-[#0d1119] rounded-xl border border-white/10 overflow-hidden shadow-2xl">
          <div className="bg-[#11151e] border-b border-white/10 px-4 pt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex flex-wrap items-center gap-1"
              role="tablist"
              aria-label="Python source files"
            >
              {FILE_TABS.map((filename) => {
                const isActive = filename === activeFile;
                return (
                  <button
                    key={filename}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFile(filename)}
                    className={`px-3.5 py-2 rounded-t-lg text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'font-semibold bg-[#0d1119] text-cyan-400 border-t border-x border-white/10'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {filename}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-mono text-slate-400 pb-2 hidden sm:inline">
              {currentFile.desc}
            </span>
          </div>

          <div className="max-h-[620px] overflow-auto">
            <table className="w-full border-collapse font-mono text-xs leading-relaxed">
              <tbody>
                {codeLines.map((line, index) => (
                  <tr key={index} className="hover:bg-white/[0.02]">
                    <td className="select-none text-right pr-4 pl-4 py-0.5 text-slate-600 tabular-nums w-12 border-r border-white/5 align-top">
                      {index + 1}
                    </td>
                    <td className="pl-4 pr-6 py-0.5 text-slate-200 whitespace-pre">
                      {line || ' '}
                    </td>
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
