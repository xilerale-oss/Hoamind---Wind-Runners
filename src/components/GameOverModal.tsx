import { ArrowRight, Globe, Home, RotateCcw, Shield } from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import type { Locale, RunSummary } from '../game/types';
import { ChamferButton } from './ChamferButton';
import { RunnerPortrait } from './SpriteCropImg';

interface GameOverModalProps {
  mode: 'revive' | 'gameover';
  summary: RunSummary;
  locale: Locale;
  onToggleLocale: () => void;
  onRevive: () => void;
  onFinalizeSummary: () => void;
  onPlayAgain: () => void;
  onMenu: () => void;
}

export function GameOverModal({
  mode,
  summary,
  locale,
  onToggleLocale,
  onRevive,
  onFinalizeSummary,
  onPlayAgain,
  onMenu,
}: GameOverModalProps) {
  const t = TRANSLATIONS[locale].summary;
  const langAria = TRANSLATIONS[locale].langToggleAria;
  const isReviveMode = mode === 'revive';
  const multFormatted = summary.multiplier.total.toFixed(2).replace(/\.?0+$/, '');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#09111f]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      data-testid="summary-modal"
    >
      <div className="stone-frame-gold chamfer-lg w-full max-w-lg max-h-[94vh] overflow-hidden">
        <div className="stone-inner chamfer-lg px-5 py-5 sm:px-7 sm:py-6 flex flex-col gap-5">
          {/* Header: Runner Portrait, Title, EN/VN Toggle */}
          <div className="flex items-center justify-between gap-3 border-b border-[#f4c430]/25 pb-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="stone-frame-steel chamfer-sm shrink-0">
                <div className="stone-inner chamfer-sm p-1.5 flex items-center justify-center bg-[#14233b]">
                  <RunnerPortrait runner={summary.runner} pose="fail" size={50} />
                </div>
              </div>
              <h2
                id="summary-modal-title"
                className="title-carved text-2xl sm:text-3xl font-bold leading-tight truncate"
              >
                {isReviveMode ? t.reviveTitle : t.gameOverTitle}
              </h2>
            </div>

            <ChamferButton
              variant="steel"
              size="sm"
              onClick={onToggleLocale}
              aria-label={langAria}
              data-testid="summary-lang-toggle"
            >
              <Globe className="w-3.5 h-3.5 text-[#ffe07d]" aria-hidden="true" />
              <span>{locale.toUpperCase()}</span>
            </ChamferButton>
          </div>

          {/* ONLY the 3 Essential Metrics: Distance, Flowers, Multiplier */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5" data-testid="summary-metrics">
            <div className="bg-[#0e1b2f] border border-[#2d6f89]/65 chamfer-sm px-3 py-3.5 flex flex-col items-center justify-center text-center gap-1">
              <span className="font-ui text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-[#9fb8d1]">
                {t.distanceLabel}
              </span>
              <span className="font-num font-bold text-2xl sm:text-3xl text-[#f4f1e6] leading-none">
                {summary.distanceMeters.toLocaleString()}
                <span className="text-sm font-semibold text-[#a6bfd6] ml-0.5">m</span>
              </span>
            </div>

            <div className="bg-[#1b1230] border border-[#8a6be8]/65 chamfer-sm px-3 py-3.5 flex flex-col items-center justify-center text-center gap-1">
              <span className="font-ui text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-[#c7b3ff]">
                {t.flowersLabel}
              </span>
              <span className="font-num font-bold text-2xl sm:text-3xl text-[#ffe07d] leading-none">
                {summary.flowerScore.toLocaleString()}
              </span>
              <span className="font-num text-[11px] text-[#b4a1e0] leading-none">
                ({summary.totalFlowers})
              </span>
            </div>

            <div className="bg-[#21190c] border border-[#f4c430]/55 chamfer-sm px-3 py-3.5 flex flex-col items-center justify-center text-center gap-1">
              <span className="font-ui text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-[#e9d59b]">
                {t.multiplierLabel}
              </span>
              <span className="font-num font-bold text-2xl sm:text-3xl text-[#fff2c2] leading-none">
                {multFormatted}×
              </span>
            </div>
          </div>

          {/* ONLY 2 Primary Action Buttons */}
          {isReviveMode ? (
            <div className="grid grid-cols-2 gap-3" data-testid="summary-actions">
              <ChamferButton
                variant="gold"
                size="lg"
                disabled={!summary.canAffordRevive || summary.nextReviveCost === null}
                onClick={onRevive}
                className="w-full"
              >
                <Shield className="w-4 h-4" aria-hidden="true" />
                <span>
                  {summary.nextReviveCost !== null
                    ? t.reviveBtn(summary.nextReviveCost)
                    : t.noRevivesBtn}
                </span>
              </ChamferButton>

              <ChamferButton
                variant="steel"
                size="lg"
                onClick={onFinalizeSummary}
                className="w-full"
              >
                <span>{t.endRunBtn}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </ChamferButton>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3" data-testid="summary-actions">
              <ChamferButton
                variant="gold"
                size="lg"
                data-start="true"
                onClick={onPlayAgain}
                className="w-full"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{t.restartBtn}</span>
              </ChamferButton>

              <ChamferButton variant="steel" size="lg" onClick={onMenu} className="w-full">
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>{t.menuBtn}</span>
              </ChamferButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
