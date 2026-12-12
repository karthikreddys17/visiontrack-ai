export type WorkspaceView = 'studio' | 'architecture' | 'code' | 'rubric';

interface NavbarProps {
  activeView: WorkspaceView;
  isWebcamActive: boolean;
  onSelectView: (view: WorkspaceView) => void;
  onPrimaryAction: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'studio', label: 'Live Studio' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'code', label: 'Python Code' },
  { id: 'rubric', label: 'Checklist' },
];

export function Navbar({
  activeView,
  isWebcamActive,
  onSelectView,
  onPrimaryAction,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#090b10]/90 backdrop-blur-md border-b border-white/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectView('studio')}
          className="font-display font-bold text-lg tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-500 rounded"
        >
          VisionTrack <span className="text-cyan-400">AI</span>
        </button>

        <nav
          aria-label="Workspace Navigation"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-500 ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden sm:block shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className={`inline-flex items-center justify-center px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 ${
              isWebcamActive
                ? 'bg-rose-500 hover:bg-rose-400 text-white focus-visible:outline-rose-300'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 focus-visible:outline-cyan-300'
            }`}
          >
            {isWebcamActive ? 'Stop Webcam' : 'Start Webcam'}
          </button>
        </div>
      </div>
    </header>
  );
}
