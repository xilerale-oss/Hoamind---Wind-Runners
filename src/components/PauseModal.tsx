import { Home, Maximize2, Minimize2, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { ChamferButton } from './ChamferButton';

interface PauseModalProps {
  musicEnabled: boolean;
  isFullscreen: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onMenu: () => void;
}

export function PauseModal({
  musicEnabled,
  isFullscreen,
  onResume,
  onRestart,
  onToggleMusic,
  onToggleFullscreen,
  onMenu,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0b1322]/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="stone-frame-gold chamfer-lg w-full max-w-sm">
        <div className="stone-inner chamfer-lg px-7 py-7 flex flex-col items-center gap-5">
          <div className="text-center">
            <h2 id="pause-title" className="title-carved text-3xl font-bold">
              Paused
            </h2>
          </div>

          <div className="w-full flex flex-col gap-3">
            <ChamferButton variant="gold" size="lg" onClick={onResume} className="w-full">
              <Play className="w-4 h-4 fill-[#1b1507]" aria-hidden="true" />
              <span>Resume</span>
            </ChamferButton>

            <ChamferButton variant="steel" size="md" onClick={onRestart} className="w-full">
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Restart</span>
            </ChamferButton>

            <ChamferButton variant="steel" size="md" onClick={onToggleMusic} className="w-full">
              {musicEnabled ? (
                <Volume2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#9cb4c9]" aria-hidden="true" />
              )}
              <span>{musicEnabled ? 'Music On' : 'Music Off'}</span>
            </ChamferButton>

            <ChamferButton variant="steel" size="md" onClick={onToggleFullscreen} className="w-full">
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4 text-[#ffe07d]" aria-hidden="true" />
              )}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </ChamferButton>

            <ChamferButton variant="steel" size="md" onClick={onMenu} className="w-full">
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Menu</span>
            </ChamferButton>
          </div>
        </div>
      </div>
    </div>
  );
}
