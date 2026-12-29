import { Maximize2, Minimize2, Play, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import type { RunnerId } from '../game/types';
import { ChamferButton } from './ChamferButton';
import { RunnerPortrait } from './SpriteCropImg';

interface MainMenuProps {
  runner: RunnerId;
  bestScore: number;
  bestDistance: number;
  dingBank: number;
  musicEnabled: boolean;
  isFullscreen: boolean;
  onSelectRunner: (runner: RunnerId) => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onLaunch: () => void;
}

export function MainMenu({
  runner,
  bestScore,
  bestDistance,
  dingBank,
  musicEnabled,
  isFullscreen,
  onSelectRunner,
  onToggleMusic,
  onToggleFullscreen,
  onLaunch,
}: MainMenuProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between safe-pad pointer-events-none">
      {/* Top Bar: Best Record, Ding Bank, Music & Fullscreen Toggles */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap pointer-events-auto">
          <div className="stone-frame-steel chamfer-sm">
            <div className="stone-inner chamfer-sm px-3.5 py-2 flex items-center gap-3">
              <Trophy className="w-4 h-4 text-[#f4c430] shrink-0" aria-hidden="true" />
              <div className="flex items-baseline gap-2.5">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[11px] font-ui uppercase tracking-[0.14em] text-[#a7c2d8]">
                    Best
                  </span>
                  <span className="font-num font-bold text-base text-[#ffe07d]">
                    {bestScore.toLocaleString()}
                  </span>
                </div>
                <span className="text-[#4a6f8c]" aria-hidden="true">
                  /
                </span>
                <span className="font-num font-semibold text-sm text-[#e8f0f6]">
                  {bestDistance.toLocaleString()}m
                </span>
              </div>
            </div>
          </div>

          <div className="stone-frame-gold chamfer-sm" title="Spendable Dings for revives">
            <div className="stone-inner chamfer-sm px-3.5 py-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#ffe07d] shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-ui uppercase tracking-[0.14em] text-[#d9c48c]">
                Dings
              </span>
              <span className="font-num font-bold text-base text-[#ffe07d]">
                {dingBank.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <ChamferButton
            variant="steel"
            size="sm"
            onClick={onToggleMusic}
            aria-label={musicEnabled ? 'Turn music off' : 'Turn music on'}
          >
            {musicEnabled ? (
              <Volume2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#9cb4c9]" aria-hidden="true" />
            )}
            <span>{musicEnabled ? 'Music On' : 'Music Off'}</span>
          </ChamferButton>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#6fa3c2] via-[#2d6f89] to-[#132238] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm w-9 h-9 flex items-center justify-center bg-gradient-to-b from-[#1b4d72] to-[#132238] text-[#ffe07d]">
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>
        </div>
      </div>

      {/* Right-shifted focal composition leaving runner visible on the left walkway */}
      <div className="flex-1 flex items-center justify-center md:justify-end md:pr-[8%] lg:pr-[12%]">
        <div className="flex flex-col items-center md:items-end text-center md:text-right gap-5 pointer-events-auto max-w-lg">
          {/* Carved Title Lockup */}
          <div className="flex flex-col items-center md:items-end gap-1">
            <h1 className="title-carved text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-none">
              Hoamind
            </h1>
            <div className="flex items-center gap-3 mt-1">
              <span className="h-[2px] w-8 bg-[#f4c430]/80" aria-hidden="true" />
              <span className="title-carved-sub text-sm sm:text-base font-bold uppercase">
                Wind Runners
              </span>
              <span className="h-[2px] w-8 bg-[#f4c430]/80" aria-hidden="true" />
            </div>
          </div>

          {/* Runner Selector Plaque */}
          <div
            className="flex items-center gap-3"
            role="radiogroup"
            aria-label="Choose your runner"
          >
            {(['pampi', 'jonsi'] as const).map((id) => {
              const selected = runner === id;
              const label = id === 'pampi' ? 'Pampi' : 'Jonsi';
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onSelectRunner(id)}
                  className={`btn-hoa chamfer-md p-[2px] transition-transform ${
                    selected
                      ? 'bg-gradient-to-b from-[#fff1ad] via-[#f4c430] to-[#9b6b0e] scale-[1.03]'
                      : 'bg-gradient-to-b from-[#5d8ba8] via-[#285374] to-[#132238] opacity-85 hover:opacity-100'
                  }`}
                >
                  <div
                    className={`chamfer-md px-4 py-2.5 flex items-center gap-3 ${
                      selected
                        ? 'bg-gradient-to-b from-[#2b4270] to-[#162742]'
                        : 'bg-gradient-to-b from-[#1a3352] to-[#112036]'
                    }`}
                  >
                    <RunnerPortrait runner={id} size={46} />
                    <div className="flex flex-col items-start">
                      <span
                        className={`font-display font-bold text-base leading-tight ${
                          selected ? 'text-[#ffe07d]' : 'text-[#dbe6f0]'
                        }`}
                      >
                        {label}
                      </span>
                      <span className="font-ui text-[10px] uppercase tracking-[0.14em] text-[#9cb4c9]">
                        {selected ? 'Selected' : 'Select'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Primary Gold Launch CTA */}
          <ChamferButton
            variant="gold"
            size="lg"
            data-start="true"
            onClick={onLaunch}
            className="min-w-[240px]"
          >
            <Play className="w-5 h-5 fill-[#1b1507]" aria-hidden="true" />
            <span>Launch Game</span>
          </ChamferButton>
        </div>
      </div>

      {/* Bottom Safe-Area Touch Control Hint */}
      <div className="flex items-center justify-center">
        <p className="font-ui text-xs sm:text-sm tracking-[0.08em] text-[#f4ead4]/90 hud-text-shadow">
          Tap &amp; Hold to Fly · Release to Glide
        </p>
      </div>
    </div>
  );
}
