import {
  BookOpen,
  Globe,
  Maximize2,
  Minimize2,
  Play,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import { ASSET_PATHS, type Locale } from '../game/types';
import { ChamferButton } from './ChamferButton';

interface MainMenuProps {
  bestScore: number;
  bestDistance: number;
  dingBank: number;
  musicEnabled: boolean;
  isFullscreen: boolean;
  locale: Locale;
  assetProgress?: number;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onToggleLocale: () => void;
  onOpenRules: () => void;
  onLaunch: () => void;
}

export function MainMenu({
  bestScore,
  bestDistance,
  dingBank,
  musicEnabled,
  isFullscreen,
  locale,
  assetProgress = 100,
  onToggleMusic,
  onToggleFullscreen,
  onToggleLocale,
  onOpenRules,
  onLaunch,
}: MainMenuProps) {
  const t = TRANSLATIONS[locale].menu;
  const langAria = TRANSLATIONS[locale].langToggleAria;

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#0e1827]"
      data-testid="home-screen"
    >
      {/* Official 16:9 Cover Artwork preserved cleanly without cropping painted HOAMIND emblem */}
      <img
        src={ASSET_PATHS.cover}
        alt="HOAMIND — WIND RUNNERS"
        draggable={false}
        className="absolute inset-0 w-full h-full object-contain object-center select-none pointer-events-none"
      />
      {/* Seamless slate side/bottom scrim blending cover artwork into ultra-wide viewports */}
      <div
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#0e1827]/25 via-transparent to-[#0e1827]/84"
        aria-hidden="true"
      />

      {/* Compact Top Corners: Icon + Best (left) | EN/VN + Music + Fullscreen >=44px (right) — ZERO logo overlap */}
      <div className="relative z-10 flex items-start justify-between gap-2 safe-pad pb-0">
        <div className="flex items-center gap-1.5">
          <img
            src={ASSET_PATHS.icon}
            alt="HOAMIND icon"
            draggable={false}
            className="w-11 h-11 object-cover chamfer-sm border-2 border-[#d6a336] shadow-[0_6px_16px_rgba(8,12,22,0.6)] shrink-0"
          />
          <div className="stone-frame-steel chamfer-sm">
            <div className="stone-inner chamfer-sm px-2.5 h-10 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#f7c948] shrink-0" aria-hidden="true" />
              <span className="font-num font-bold text-xs text-[#fff0b8]">
                {bestScore.toLocaleString()}
              </span>
              <span className="text-[#4a5568]" aria-hidden="true">
                /
              </span>
              <span className="font-num font-semibold text-xs text-[#e5eef6]">
                {bestDistance.toLocaleString()}m
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLocale}
            aria-label={langAria}
            title={langAria}
            data-testid="menu-lang-toggle"
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#4a5568] to-[#2a3441] shadow-[0_6px_14px_rgba(8,12,22,0.5)]"
          >
            <span className="chamfer-sm h-11 min-w-[44px] px-2.5 flex items-center justify-center gap-1 bg-[#1b2d45] text-[#fff0b8] font-ui font-bold text-[11px] uppercase tracking-[0.08em]">
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{locale.toUpperCase()}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            aria-label={musicEnabled ? t.musicOnAria : t.musicOffAria}
            title={musicEnabled ? t.musicOn : t.musicOff}
            data-testid="menu-music-toggle"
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
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
            title={isFullscreen ? t.fullscreenExit : t.fullscreenEnter}
            data-testid="menu-fullscreen-toggle"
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
        </div>
      </div>

      {/* Bottom Action Dock: DING Bank + LAUNCH GAME + RULES */}
      <div className="relative z-10 flex flex-col items-center gap-2 safe-pad pt-0">
        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <div className="stone-frame-gold chamfer-sm hidden sm:block" title={t.dingTooltip}>
            <div className="stone-inner chamfer-sm px-3 h-12 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#f7c948] shrink-0" aria-hidden="true" />
              <span className="font-num font-bold text-sm text-[#fff0b8]">
                {dingBank.toLocaleString()}
              </span>
              <span className="font-ui text-[10px] font-bold uppercase tracking-[0.1em] text-[#d6a336]">
                {t.ding}
              </span>
            </div>
          </div>

          <ChamferButton
            variant="gold"
            size="lg"
            data-start="true"
            data-testid="menu-launch-btn"
            onClick={onLaunch}
            className="min-w-[210px]"
          >
            <Play className="w-5 h-5 fill-[#1c140a]" aria-hidden="true" />
            <span>{t.launchGame}</span>
          </ChamferButton>

          <ChamferButton
            variant="steel"
            size="lg"
            data-testid="menu-rules-btn"
            onClick={onOpenRules}
            className="min-w-[136px]"
          >
            <BookOpen className="w-4 h-4 text-[#fff0b8]" aria-hidden="true" />
            <span>{t.rules}</span>
          </ChamferButton>
        </div>

        <p className="font-ui text-[11px] font-bold uppercase tracking-[0.12em] text-[#f4ead4]/92 hud-text-shadow">
          {t.touchHint}
        </p>

        {assetProgress < 100 && (
          <div
            className="w-40 h-1 bg-[#0e1827]/80 overflow-hidden"
            aria-label="Loading assets"
            data-testid="menu-asset-progress"
          >
            <div
              className="h-full bg-gradient-to-r from-[#67e8f9] via-[#fff0b8] to-[#d6a336] transition-[width] duration-150"
              style={{ width: `${Math.max(8, Math.min(100, assetProgress))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
