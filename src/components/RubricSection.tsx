import { RUBRIC_CARDS } from '../data/visionTrackData';

export function RubricSection() {
  return (
    <section className="bg-obsidian-grid min-h-[calc(100vh-3.5rem)] py-10 lg:py-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-3xl">
          <div className="text-xs font-mono font-medium text-emerald-400">
            Engineering Verification
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-white mt-1.5 text-balance">
            Implementation Checklist &amp; Technical Walkthrough
          </h1>
          <p className="text-sm sm:text-base text-slate-400 mt-2 leading-relaxed">
            Verification of every detection, tracking, and telemetry requirement alongside
            architectural notes for live technical walkthroughs.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {RUBRIC_CARDS.map((card) => (
            <div
              key={card.code}
              className={`p-5 rounded-xl border space-y-2.5 ${
                card.highlight
                  ? 'border-cyan-500/40 bg-cyan-500/[0.07]'
                  : 'border-white/10 bg-[#11151e]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span
                  className={`font-semibold ${
                    card.highlight ? 'text-cyan-400' : 'text-emerald-400'
                  }`}
                >
                  {card.status}
                </span>
                <span className="text-slate-500">{card.code}</span>
              </div>
              <h2 className="font-display text-base font-bold text-white">{card.title}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{card.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
