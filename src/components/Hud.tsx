import {
  Maximize2,
  Minimize2,
  Pause,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import type { HudSnapshot, Locale } from '../game/types';
import { FlowerSpriteIcon } from './SpriteCropImg';

interface HudProps {
  hud: HudSnapshot;
  musicEnabled: boolean;
  isFullscreen: boolean;
  locale: Locale;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onPause: () => void;
}

const TIER_FRAME_CLASS: Record<1 | 2 | 3 | 4, string> = {
  1: 'stone-frame-steel',
  2: 'stone-frame-gold',
  3: 'stone-frame-violet',
  4: 'stone-frame-gold',
};

const TIER_TEXT_CLASS: Record<1 | 2 | 3 | 4, string> = {
  1: 'text-[#d4e8f7]',
  2: 'text-[#ffe07d]',
  3: 'text-[#d8bfff]',
  4: 'text-[#ffba7a]',
};

export function Hud({
  hud,
  musicEnabled,
  isFullscreen,
  locale,
  onToggleMusic,
  onToggleFullscreen,
  onPause,
}: HudProps) {
  const t = TRANSLATIONS[locale].hud;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-pad flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Compact Distance / Score / Multiplier / Tier Cluster */}
        <div className="flex flex-wrap items-start gap-2">
          <div className="stone-frame-gold chamfer-sm">
            <div className="stone-inner chamfer-sm px-3.5 py-1.5 flex items-baseline gap-3.5">
              <div className="flex flex-col leading-none">
                <span className="font-ui text-[10px] uppercase tracking-[0.16em] text-[#b8c7d9]">
                  {t.distance}
                </span>
                <span className="font-num font-bold text-xl sm:text-2xl text-[#f7f2e3]">
                  {hud.distanceMeters.toLocaleString()}
                  <span className="text-xs font-semibold text-[#c5d3e2] ml-0.5">m</span>
                </span>
              </div>

              <div className="h-7 w-[1px] bg-[#f4c430]/30 self-center" aria-hidden="true" />

              <div className="flex flex-col leading-none">
                <span className="font-ui text-[10px] uppercase tracking-[0.16em] text-[#ffe07d]/80">
                  {t.score}
                </span>
                <span className="font-num font-bold text-xl sm:text-2xl text-[#ffe07d]">
                  {hud.score.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Active Multiplier Badge */}
          <div className="stone-frame-violet chamfer-sm">
            <div className="stone-inner chamfer-sm px-3 py-1.5 flex flex-col items-center leading-none">
              <span className="font-ui text-[10px] uppercase tracking-[0.14em] text-[#d0bfff]">
                {t.mult}
              </span>
              <span className="font-num font-bold text-lg sm:text-xl text-[#fff7d6]">
                {hud.multiplier.toFixed(2).replace(/\.?0+$/, '')}×
              </span>
            </div>
          </div>

          {/* Compact Difficulty Tier Badge */}
          <div className={`${TIER_FRAME_CLASS[hud.tier]} chamfer-sm`}>
            <div className="stone-inner chamfer-sm px-2.5 py-1.5 flex flex-col items-center leading-none">
              <span className="font-ui text-[10px] uppercase tracking-[0.14em] text-[#b8c7d9]">
                T{hud.tier}
              </span>
              <span
                className={`font-ui font-semibold text-xs sm:text-sm tracking-[0.06em] ${TIER_TEXT_CLASS[hud.tier]}`}
              >
                {t.tiers[hud.tier]}
              </span>
            </div>
          </div>

          {/* Compact Flower Tally */}
          <div className="stone-frame-steel chamfer-sm hidden sm:block">
            <div className="stone-inner chamfer-sm px-3 py-1.5 flex items-center gap-3">
              <div className="flex items-center gap-1" title={t.blueLotusTitle}>
                <FlowerSpriteIcon type="blue" size={20} />
                <span className="font-num font-semibold text-sm text-[#a6e6ff]">
                  {hud.blueCount}
                </span>
              </div>
              <div className="flex items-center gap-1" title={t.violetLotusTitle}>
                <FlowerSpriteIcon type="violet" size={20} />
                <span className="font-num font-semibold text-sm text-[#d2b8ff]">
                  {hud.violetCount}
                </span>
              </div>
              <div className="flex items-center gap-1" title={t.goldLotusTitle}>
                <FlowerSpriteIcon type="gold" size={20} />
                <span className="font-num font-semibold text-sm text-[#ffe07d]">
                  {hud.goldCount}
                </span>
              </div>
            </div>
          </div>

          {/* Run Dings earned indicator */}
          <div className="stone-frame-steel chamfer-sm hidden md:block">
            <div className="stone-inner chamfer-sm px-2.5 py-1.5 flex items-center gap-1.5 leading-none">
              <Sparkles className="w-3.5 h-3.5 text-[#ffe07d]" aria-hidden="true" />
              <span className="font-num font-semibold text-sm text-[#ffe07d]">
                +{hud.runDings.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Active 5s Diamond Aura Shield Timer Badge */}
          {hud.auraTimeLeft > 0 && (
            <div
              className={`stone-frame-violet chamfer-sm ${
                hud.auraTimeLeft < 1.2 ? 'animate-pulse' : ''
              }`}
              data-testid="hud-aura-timer"
            >
              <div className="stone-inner chamfer-sm px-3 py-1.5 flex flex-col gap-1 min-w-[96px]">
                <div className="flex items-center justify-between gap-2 leading-none">
                  <span className="flex items-center gap-1 font-ui text-[10px] font-bold uppercase tracking-[0.12em] text-[#9bf5ff]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#9bf5ff]" aria-hidden="true" />
                    {t.auraLabel}
                  </span>
                  <span className="font-num font-bold text-xs text-[#ffffff]">
                    {hud.auraTimeLeft.toFixed(1)}s
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#0e1b2f] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#67e8f9] via-[#c4b5fd] to-[#fde047] transition-[width] duration-75"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (hud.auraTimeLeft / Math.max(0.1, hud.auraDuration)) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Touch-Friendly Music, Fullscreen & Pause Controls */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleMusic();
            }}
            aria-label={musicEnabled ? t.musicOnAria : t.musicOffAria}
            title={musicEnabled ? t.musicOnAria : t.musicOffAria}
            aria-pressed={musicEnabled}
            data-testid="hud-music-toggle"
            className={`btn-hoa chamfer-sm p-[2px] bg-gradient-to-b shadow-[0_6px_14px_rgba(8,12,22,0.5)] ${
              musicEnabled
                ? 'from-[#6fa3c2] via-[#2d6f89] to-[#132238]'
                : 'from-[#536b80] via-[#273d52] to-[#132238]'
            }`}
          >
            <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-gradient-to-b from-[#1b4d72] to-[#132238]">
              {musicEnabled ? (
                <Volume2 className="w-5 h-5 text-[#ffe07d]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-5 h-5 text-[#9cb4c9]" aria-hidden="true" />
              )}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
            title={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#6fa3c2] via-[#2d6f89] to-[#132238] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-gradient-to-b from-[#1b4d72] to-[#132238] text-[#ffe07d]">
              {isFullscreen ? (
                <Minimize2 className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-5 h-5" aria-hidden="true" />
              )}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onPause();
            }}
            aria-label={t.pauseAria}
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#ffe07d] via-[#f4c430] to-[#9b6b0e] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-gradient-to-b from-[#233258] to-[#132238] text-[#ffe07d]">
              <Pause className="w-5 h-5 fill-[#ffe07d]" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
