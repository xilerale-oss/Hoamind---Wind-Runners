import { ArrowLeft, Check, Globe, Maximize2, Minimize2, Play, Volume2, VolumeX } from 'lucide-react';
import { TRANSLATIONS } from '../game/i18n';
import { ASSET_PATHS, type Locale, type RunnerId } from '../game/types';
import { ChamferButton } from './ChamferButton';
import { RunnerPortrait } from './SpriteCropImg';

interface CharacterSelectScreenProps {
  runner: RunnerId;
  musicEnabled: boolean;
  isFullscreen: boolean;
  locale: Locale;
  onSelectRunner: (runner: RunnerId) => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onToggleLocale: () => void;
  onBack: () => void;
  onPlay: () => void;
}

export function CharacterSelectScreen({
  runner,
  musicEnabled,
  isFullscreen,
  locale,
  onSelectRunner,
  onToggleMusic,
  onToggleFullscreen,
  onToggleLocale,
  onBack,
  onPlay,
}: CharacterSelectScreenProps) {
  const t = TRANSLATIONS[locale].select;
  const menuT = TRANSLATIONS[locale].menu;
  const langAria = TRANSLATIONS[locale].langToggleAria;

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between safe-pad bg-gradient-to-b from-[#17263b]/88 via-[#0e1827]/84 to-[#0e1827]/92"
      data-testid="select-screen"
    >
      {/* Top Bar: Back + Brand Icon | Utility Controls (>= 44px) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ChamferButton variant="steel" size="sm" onClick={onBack} data-testid="select-back">
            <ArrowLeft className="w-4 h-4 text-[#fff0b8]" aria-hidden="true" />
            <span>{t.back}</span>
          </ChamferButton>

          <img
            src={ASSET_PATHS.icon}
            alt="HOAMIND"
            draggable={false}
            className="hidden sm:block w-10 h-10 object-cover chamfer-sm border border-[#d6a336]/70"
          />
        </div>

        <div className="flex items-center gap-2">
          <ChamferButton
            variant="steel"
            size="sm"
            onClick={onToggleLocale}
            aria-label={langAria}
            data-testid="select-lang-toggle"
          >
            <Globe className="w-4 h-4 text-[#fff0b8]" aria-hidden="true" />
            <span>{locale === 'en' ? 'EN / VN' : 'VN / EN'}</span>
          </ChamferButton>

          <ChamferButton
            variant="steel"
            size="sm"
            onClick={onToggleMusic}
            aria-label={musicEnabled ? menuT.musicOnAria : menuT.musicOffAria}
          >
            {musicEnabled ? (
              <Volume2 className="w-4 h-4 text-[#fff0b8]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#9cb4c9]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{musicEnabled ? menuT.musicOn : menuT.musicOff}</span>
          </ChamferButton>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? menuT.fullscreenExit : menuT.fullscreenEnter}
            title={isFullscreen ? menuT.fullscreenExit : menuT.fullscreenEnter}
            className="btn-hoa chamfer-sm p-[2px] bg-gradient-to-b from-[#4a5568] to-[#2a3441]"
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

      {/* Center: Dedicated Title + 2 Framed Character Cards (PAMPI / JONSI) */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 sm:gap-3 py-1">
        <h2 className="title-carved text-2xl sm:text-3xl font-extrabold text-center leading-tight">
          {t.title}
        </h2>

        <div
          className="grid grid-cols-2 gap-3 sm:gap-5 w-full max-w-2xl"
          role="radiogroup"
          aria-label={t.chooseRunnerAria}
        >
          {(['pampi', 'jonsi'] as const).map((id) => {
            const selected = runner === id;
            const name = id === 'pampi' ? 'PAMPI' : 'JONSI';
            const role = id === 'pampi' ? t.pampiRole : t.jonsiRole;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                data-testid={`select-card-${id}`}
                onClick={() => onSelectRunner(id)}
                className={`btn-hoa chamfer-lg p-[2px] transition-transform ${
                  selected
                    ? 'bg-gradient-to-b from-[#fff0b8] via-[#d6a336] to-[#8c5a14] scale-[1.01] shadow-[0_14px_34px_rgba(214,163,54,0.28)]'
                    : 'bg-gradient-to-b from-[#4a5568] to-[#2a3441] opacity-85 hover:opacity-100'
                }`}
              >
                <div
                  className={`chamfer-lg px-3 py-2.5 sm:px-5 sm:py-3 flex flex-col items-center gap-1.5 sm:gap-2 ${
                    selected
                      ? 'bg-gradient-to-b from-[#1e324d] to-[#0f1928]'
                      : 'bg-gradient-to-b from-[#17263b] to-[#0f1928]'
                  }`}
                >
                  <div className="relative flex items-center justify-center h-[84px] sm:h-[98px]">
                    <RunnerPortrait runner={id} size={96} className="max-h-full w-auto" />
                  </div>

                  <div className="flex flex-col items-center gap-0.5">
                    <span
                      className={`font-display font-extrabold text-lg sm:text-xl leading-tight ${
                        selected ? 'text-[#fff0b8]' : 'text-[#dbe6f0]'
                      }`}
                    >
                      {name}
                    </span>
                    <span className="font-ui text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-[#9cb4c9]">
                      {role}
                    </span>
                  </div>

                  <div
                    className={`chamfer-sm px-3 py-0.5 font-ui text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] inline-flex items-center gap-1 ${
                      selected
                        ? 'bg-[#d6a336]/20 text-[#fff0b8] border border-[#d6a336]/70'
                        : 'bg-[#1b2d45] text-[#a7c2d8] border border-[#4a5568]/60'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{selected ? t.selected : t.choose}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom: Primary Gold Start Action */}
      <div className="flex items-center justify-center pb-1">
        <ChamferButton
          variant="gold"
          size="md"
          data-start="true"
          data-testid="select-play-btn"
          onClick={onPlay}
          className="min-w-[220px]"
        >
          <Play className="w-5 h-5 fill-[#1c140a]" aria-hidden="true" />
          <span>{t.play}</span>
        </ChamferButton>
      </div>
    </div>
  );
}
