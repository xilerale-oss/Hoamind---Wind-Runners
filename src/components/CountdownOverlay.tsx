import { TRANSLATIONS } from '../game/i18n';
import type { Locale } from '../game/types';

interface CountdownOverlayProps {
  value: 3 | 2 | 1 | 0;
  locale: Locale;
}

export function CountdownOverlay({ value, locale }: CountdownOverlayProps) {
  const isGo = value === 0;
  const goLabel = TRANSLATIONS[locale].countdown.go;

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex items-center justify-center"
      aria-live="assertive"
      data-testid="countdown-overlay"
    >
      <div
        key={value}
        className={`stone-frame-gold chamfer-md animate-[countdownPop_0.42s_cubic-bezier(0.22,1,0.36,1)_both] ${
          isGo ? 'shadow-[0_0_48px_rgba(255,214,90,0.65)]' : 'shadow-[0_14px_34px_rgba(8,12,22,0.62)]'
        }`}
      >
        <div className="stone-inner chamfer-md px-10 py-5 flex flex-col items-center justify-center min-w-[144px]">
          <span
            className={`font-display font-bold leading-none select-none ${
              isGo
                ? 'text-5xl sm:text-6xl tracking-[0.14em] text-[#ffe899]'
                : 'text-7xl sm:text-8xl text-[#fff5d0]'
            }`}
          >
            {isGo ? goLabel : value}
          </span>
        </div>
      </div>
    </div>
  );
}
