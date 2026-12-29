import { Maximize2, Smartphone } from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import type { Locale } from '../game/types';
import { ChamferButton } from './ChamferButton';

interface RotateOverlayProps {
  locale: Locale;
  onRequestFullscreen: () => void;
}

export function RotateOverlay({ locale, onRequestFullscreen }: RotateOverlayProps) {
  const t = TRANSLATIONS[locale].rotate;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#0d1829]/96"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-overlay-title"
      data-testid="rotate-overlay"
    >
      <div className="stone-frame-gold chamfer-lg w-full max-w-sm">
        <div className="stone-inner chamfer-lg px-7 py-8 flex flex-col items-center text-center gap-5">
          <div className="w-16 h-16 chamfer-md bg-[#182942] border border-[#f4c430]/50 flex items-center justify-center">
            <Smartphone
              className="w-9 h-9 text-[#ffe07d] -rotate-90 transition-transform"
              aria-hidden="true"
            />
          </div>

          <div className="flex flex-col gap-2">
            <h2
              id="rotate-overlay-title"
              className="title-carved text-2xl sm:text-3xl font-bold leading-tight"
            >
              {t.title}
            </h2>
            <p className="font-ui text-sm text-[#c8d8e8] leading-relaxed">{t.description}</p>
          </div>

          <ChamferButton variant="gold" size="md" onClick={onRequestFullscreen} className="w-full">
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
            <span>{t.enterFullscreen}</span>
          </ChamferButton>
        </div>
      </div>
    </div>
  );
}
