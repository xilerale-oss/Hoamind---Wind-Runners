import {
  Globe,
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
  onToggleLocale: () => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onPause: () => void;
}

export function Hud({
  hud,
  musicEnabled,
  isFullscreen,
  locale,
  onToggleLocale,
  onToggleMusic,
  onToggleFullscreen,
  onPause,
}: HudProps) {
  const t = TRANSLATIONS[locale].hud;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-pad flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2.5">
        {/* Top-Left Minimalist Distance / Score / Multiplier / Flowers / Aura */}
        <div className="flex flex-wrap items-start gap-2">
          <div className="stone-frame-gold chamfer-sm">
            <div className="stone-inner chamfer-sm px-3.5 py-1.5 flex items-baseline gap-3">
              <div className="flex flex-col leading-none">
                <span className="font-ui text-[9px] font-bold uppercase tracking-[0.14em] text-[#b8c7d9]">
                  {t.distance}
                </span>
                <span className="font-num font-bold text-lg sm:text-xl text-[#f7f2e3]">
                  {hud.distanceMeters.toLocaleString()}
                  <span className="text-[11px] font-semibold text-[#c5d3e2] ml-0.5">m</span>
                </span>
              </div>

              <div className="h-6 w-[1px] bg-[#d6a336]/35 self-center" aria-hidden="true" />

              <div className="flex flex-col leading-none">
                <span className="font-ui text-[9px] font-bold uppercase tracking-[0.14em] text-[#fff0b8]/85">
                  {t.score}
                </span>
                <span className="font-num font-bold text-lg sm:text-xl text-[#fff0b8]">
                  {hud.score.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div className="stone-frame-violet chamfer-sm">
            <div className="stone-inner chamfer-sm px-2.5 py-1.5 flex flex-col items-center leading-none">
              <span className="font-ui text-[9px] font-bold uppercase tracking-[0.12em] text-[#d0bfff]">
                {t.mult}
              </span>
              <span className="font-num font-bold text-base sm:text-lg text-[#fff7d6]">
                {hud.multiplier.toFixed(2).replace(/\.?0+$/, '')}×
              </span>
            </div>
          </div>

          <div className="stone-frame-steel chamfer-sm hidden sm:block">
            <div className="stone-inner chamfer-sm px-2.5 py-1.5 flex items-center gap-2.5">
              <div className="flex items-center gap-1" title={t.blueLotusTitle}>
                <FlowerSpriteIcon type="blue" size={18} />
                <span className="font-num font-bold text-xs text-[#9de5ff]">{hud.blueCount}</span>
              </div>
              <div className="flex items-center gap-1" title={t.violetLotusTitle}>
                <FlowerSpriteIcon type="violet" size={18} />
                <span className="font-num font-bold text-xs text-[#d2b8ff]">{hud.violetCount}</span>
              </div>
              <div className="flex items-center gap-1" title={t.goldLotusTitle}>
                <FlowerSpriteIcon type="gold" size={18} />
                <span className="font-num font-bold text-xs text-[#fff0b8]">{hud.goldCount}</span>
              </div>
            </div>
          </div>

          <div className="stone-frame-steel chamfer-sm hidden md:block">
            <div className="stone-inner chamfer-sm px-2.5 py-1.5 flex items-center gap-1.5 leading-none">
              <Sparkles className="w-3.5 h-3.5 text-[#f7c948]" aria-hidden="true" />
              <span className="font-num font-bold text-xs text-[#fff0b8]">
                +{hud.runDings.toLocaleString()} DING
              </span>
            </div>
          </div>

          {hud.auraTimeLeft > 0 && (
            <div
              className={`stone-frame-violet chamfer-sm ${
                hud.auraTimeLeft < 1.2 ? 'animate-pulse' : ''
              }`}
              data-testid="hud-aura-timer"
            >
              <div className="stone-inner chamfer-sm px-2.5 py-1.5 flex flex-col gap-1 min-w-[92px]">
                <div className="flex items-center justify-between gap-2 leading-none">
                  <span className="flex items-center gap-1 font-ui text-[9px] font-bold uppercase tracking-[0.12em] text-[#9bf5ff]">
                    <ShieldCheck className="w-3 h-3 text-[#9bf5ff]" aria-hidden="true" />
                    {t.auraLabel}
                  </span>
                  <span className="font-num font-bold text-xs text-[#ffffff]">
                    {hud.auraTimeLeft.toFixed(1)}s
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#0e1827] overflow-hidden">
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

        {/* Top-Right Utility Controls (all >= 44px touch targets) */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleLocale();
            }}
            aria-label={t.langToggleAria}
            title={t.langToggleAria}
            data-testid="hud-lang-toggle"
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#4a5568] to-[#2a3441] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm h-11 min-w-[44px] px-2.5 flex items-center justify-center gap-1 bg-[#1b2d45] text-[#fff0b8] font-ui font-bold text-[11px] uppercase tracking-[0.08em]">
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{locale.toUpperCase()}</span>
            </span>
          </button>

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
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#4a5568] to-[#2a3441] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-[#1b2d45]">
              {musicEnabled ? (
                <Volume2 className="w-5 h-5 text-[#fff0b8]" aria-hidden="true" />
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
            data-testid="hud-fullscreen-toggle"
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#4a5568] to-[#2a3441] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-[#1b2d45] text-[#fff0b8]">
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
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
            data-testid="hud-pause-btn"
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#fff0b8] via-[#d6a336] to-[#8c5a14] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-gradient-to-b from-[#1e324d] to-[#0f1928] text-[#fff0b8]">
              <Pause className="w-5 h-5 fill-[#fff0b8]" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
