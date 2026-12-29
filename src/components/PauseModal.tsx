import { Globe, Home, Maximize2, Minimize2, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import type { Locale } from '../game/types';
import { ChamferButton } from './ChamferButton';

interface PauseModalProps {
  musicEnabled: boolean;
  isFullscreen: boolean;
  locale: Locale;
  onToggleLocale: () => void;
  onResume: () => void;
  onRestart: () => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onMenu: () => void;
}

export function PauseModal({
  musicEnabled,
  isFullscreen,
  locale,
  onToggleLocale,
  onResume,
  onRestart,
  onToggleMusic,
  onToggleFullscreen,
  onMenu,
}: PauseModalProps) {
  const t = TRANSLATIONS[locale].pause;
  const langAria = TRANSLATIONS[locale].langToggleAria;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1322]/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="stone-frame-gold chamfer-lg w-full max-w-sm max-h-[94vh] overflow-hidden">
        <div className="stone-inner chamfer-lg px-6 py-5 flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-between gap-3">
            <h2 id="pause-title" className="title-carved text-2xl sm:text-3xl font-bold">
              {t.title}
            </h2>
            <ChamferButton
              variant="steel"
              size="sm"
              onClick={onToggleLocale}
              aria-label={langAria}
              data-testid="pause-lang-toggle"
            >
              <Globe className="w-3.5 h-3.5 text-[#ffe07d]" aria-hidden="true" />
              <span>{locale === 'en' ? 'EN / VN' : 'VN / EN'}</span>
            </ChamferButton>
          </div>

          <div className="w-full flex flex-col gap-2.5">
            <ChamferButton variant="gold" size="lg" onClick={onResume} className="w-full">
              <Play className="w-4 h-4 fill-[#1b1507]" aria-hidden="true" />
              <span>{t.resume}</span>
            </ChamferButton>

            <div className="grid grid-cols-2 gap-2.5">
              <ChamferButton variant="steel" size="md" onClick={onRestart} className="w-full">
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{t.restart}</span>
              </ChamferButton>

              <ChamferButton variant="steel" size="md" onClick={onMenu} className="w-full">
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>{t.menu}</span>
              </ChamferButton>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <ChamferButton variant="steel" size="md" onClick={onToggleMusic} className="w-full">
                {musicEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#9cb4c9]" aria-hidden="true" />
                )}
                <span>{musicEnabled ? t.musicOn : t.musicOff}</span>
              </ChamferButton>

              <ChamferButton
                variant="steel"
                size="md"
                onClick={onToggleFullscreen}
                className="w-full"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
                )}
                <span>{isFullscreen ? t.exitFullscreen : t.fullscreen}</span>
              </ChamferButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
