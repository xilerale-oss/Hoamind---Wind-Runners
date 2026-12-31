import { ShieldCheck, Sparkles, X } from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import type { Locale } from '../game/types';
import { ChamferButton } from './ChamferButton';
import { FlowerSpriteIcon } from './SpriteCropImg';

interface RulesModalProps {
  locale: Locale;
  onClose: () => void;
}

export function RulesModal({ locale, onClose }: RulesModalProps) {
  const t = TRANSLATIONS[locale].rules;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#080f1a]/84"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      data-testid="rules-modal"
      onClick={onClose}
    >
      <div
        className="stone-frame-gold chamfer-lg w-full max-w-xl max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="stone-inner chamfer-lg px-4 py-3 sm:px-5 sm:py-4 flex flex-col gap-2.5 overflow-y-auto">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#d6a336]/30 pb-2">
            <h2 id="rules-modal-title" className="title-carved text-xl sm:text-2xl font-extrabold">
              {t.title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#4a5568] to-[#2a3441]"
            >
              <span className="chamfer-sm w-11 h-11 flex items-center justify-center bg-[#1b2d45] text-[#fff0b8]">
                <X className="w-5 h-5" aria-hidden="true" />
              </span>
            </button>
          </div>

          {/* Compact 2x2 Grid — fits 100% inside mobile landscape 430px height with zero clipping */}
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
            <div className="bg-[#132238] border border-[#4a5568]/60 chamfer-sm p-2.5 flex flex-col gap-1">
              <span className="font-ui font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.1em] text-[#fff0b8]">
                {t.controlTitle}
              </span>
              <p className="text-[11px] sm:text-xs leading-snug text-[#dbe6f0]">{t.controlBody}</p>
            </div>

            <div className="bg-[#132238] border border-[#d6a336]/45 chamfer-sm p-2.5 flex flex-col gap-1">
              <span className="font-ui font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.1em] text-[#fff0b8] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#f7c948]" aria-hidden="true" />
                {t.flowersTitle}
              </span>
              <div className="flex items-center justify-around gap-1.5 pt-1">
                <div className="flex flex-col items-center gap-0.5">
                  <FlowerSpriteIcon type="blue" size={22} />
                  <span className="font-num font-bold text-[10px] text-[#9de5ff] whitespace-nowrap">
                    {t.blueLabel}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <FlowerSpriteIcon type="violet" size={22} />
                  <span className="font-num font-bold text-[10px] text-[#d5b8ff] whitespace-nowrap">
                    {t.violetLabel}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5">
                  <FlowerSpriteIcon type="gold" size={22} />
                  <span className="font-num font-bold text-[10px] text-[#fff0b8] whitespace-nowrap">
                    {t.goldLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#132238] border border-[#4a5568]/60 chamfer-sm p-2.5 flex flex-col gap-1">
              <span className="font-ui font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.1em] text-[#f7c948]">
                {t.hazardsTitle}
              </span>
              <p className="text-[11px] sm:text-xs leading-snug text-[#dbe6f0]">{t.hazardsBody}</p>
            </div>

            <div className="bg-[#181632] border border-[#8a6be8]/55 chamfer-sm p-2.5 flex flex-col gap-1">
              <span className="font-ui font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.1em] text-[#9bf5ff] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#9bf5ff]" aria-hidden="true" />
                {t.shieldTitle}
              </span>
              <p className="text-[11px] sm:text-xs leading-snug text-[#dbe6f0]">{t.shieldBody}</p>
            </div>
          </div>

          <div className="flex justify-center pt-0.5">
            <ChamferButton
              variant="gold"
              size="md"
              onClick={onClose}
              className="min-w-[160px]"
              data-testid="rules-close-btn"
            >
              <span>{t.close}</span>
            </ChamferButton>
          </div>
        </div>
      </div>
    </div>
  );
}
