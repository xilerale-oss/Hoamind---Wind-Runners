import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { CountdownOverlay } from './components/CountdownOverlay';
import { GameOverModal } from './components/GameOverModal';
import { Hud } from './components/Hud';
import { MainMenu } from './components/MainMenu';
import { PauseModal } from './components/PauseModal';
import { RotateOverlay } from './components/RotateOverlay';
import { RulesModal } from './components/RulesModal';
import { gameAudio } from './game/audio';
import { WindRunnersEngine } from './game/engine';
import {
  isFullscreenActive,
  isLandscapeViewport,
  toggleFullscreen,
  tryEnterFullscreenAndLandscape,
} from './game/fullscreen';
import {
  loadProgress,
  updateLocalePreference,
  updateMusicPreference,
  updateRunnerPreference,
} from './game/storage';
import { subscribeSpriteProgress } from './game/sprites';
import { AURA_CONFIG, type GamePhase, type HudSnapshot, type Locale, type RunSummary, type RunnerId } from './game/types';

function makeInitialHud(): HudSnapshot {
  const progress = loadProgress();
  return {
    phase: 'title',
    distanceMeters: 0,
    score: 0,
    runDings: 0,
    dingBank: progress.dingBank,
    flowerTotal: 0,
    blueCount: 0,
    violetCount: 0,
    goldCount: 0,
    multiplier: 1,
    streak: 0,
    runner: progress.runner,
    revivesUsed: 0,
    tier: 1,
    tierLabel: 'Dawn',
    auraTimeLeft: 0,
    auraDuration: AURA_CONFIG.DURATION,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WindRunnersEngine | null>(null);
  const phaseRef = useRef<GamePhase>('title');

  const [phase, setPhase] = useState<GamePhase>('title');
  const [countdown, setCountdown] = useState<3 | 2 | 1 | 0 | null>(null);
  const [runner, setRunner] = useState<RunnerId>(() => loadProgress().runner);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(true);
  const [locale, setLocale] = useState<Locale>(() => loadProgress().locale);
  const [bestScore, setBestScore] = useState<number>(() => loadProgress().bestScore);
  const [bestDistance, setBestDistance] = useState<number>(() => loadProgress().bestDistance);
  const [dingBank, setDingBank] = useState<number>(() => loadProgress().dingBank);
  const [hud, setHud] = useState<HudSnapshot>(() => makeInitialHud());
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());
  const [isLandscape, setIsLandscape] = useState<boolean>(() => isLandscapeViewport());
  const [assetProgress, setAssetProgress] = useState<number>(0);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);

  useEffect(() => {
    return subscribeSpriteProgress((info) => {
      const pct = info.total > 0 ? Math.round((info.loaded / info.total) * 100) : 100;
      setAssetProgress(info.tier2Ready ? 100 : pct);
    });
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    document.documentElement.lang = locale === 'vn' ? 'vi' : 'en';
  }, [locale]);

  // Track viewport orientation & fullscreen changes for landscape-exclusive UX
  useEffect(() => {
    const syncViewportState = () => {
      setIsFullscreen(isFullscreenActive());
      setIsLandscape(isLandscapeViewport());
    };
    window.addEventListener('resize', syncViewportState);
    window.addEventListener('orientationchange', syncViewportState);
    document.addEventListener('fullscreenchange', syncViewportState);
    document.addEventListener('webkitfullscreenchange', syncViewportState);
    return () => {
      window.removeEventListener('resize', syncViewportState);
      window.removeEventListener('orientationchange', syncViewportState);
      document.removeEventListener('fullscreenchange', syncViewportState);
      document.removeEventListener('webkitfullscreenchange', syncViewportState);
    };
  }, []);

  // Mount Canvas engine once; keep React updates strictly decoupled from 60fps loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new WindRunnersEngine(canvas, {
      onPhaseChange: (nextPhase) => {
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
      },
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        setDingBank(snapshot.dingBank);
      },
      onSummaryReady: (runSummary) => {
        setSummary(runSummary);
        setBestScore(runSummary.bestScore);
        setBestDistance(runSummary.bestDistance);
        setDingBank(runSummary.dingBank);
      },
      onCountdownChange: (count) => {
        setCountdown(count);
      },
    });
    engineRef.current = engine;
    engine.startLoop();

    // Support ?autostart=1 to jump directly into active run
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startRun();
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    gameAudio.unlock();
    const active = await toggleFullscreen();
    gameAudio.playToggle(active);
    setIsFullscreen(active);
    setIsLandscape(isLandscapeViewport());
  }, []);

  const handleToggleLocale = useCallback(() => {
    gameAudio.unlock();
    const next: Locale = locale === 'en' ? 'vn' : 'en';
    setLocale(next);
    updateLocalePreference(next);
    gameAudio.playToggle(next === 'vn');
  }, [locale]);

  const handleOpenSelect = useCallback(() => {
    gameAudio.unlock();
    gameAudio.playUiClick();
    setRulesOpen(false);
    setCountdown(null);
    setSummary(null);
    engineRef.current?.openCharacterSelect();
  }, []);

  const handleLaunch = useCallback(async () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    gameAudio.unlock();
    gameAudio.playUiClick();
    setRulesOpen(false);
    const res = await tryEnterFullscreenAndLandscape();
    setIsFullscreen(res.fullscreen);
    setIsLandscape(res.landscape);
    setSummary(null);
    engineRef.current?.startRun();
  }, []);

  const handleRevive = useCallback(() => {
    gameAudio.unlock();
    const ok = engineRef.current?.reviveRun();
    if (ok) {
      setSummary(null);
      if (engineRef.current) {
        setDingBank(engineRef.current.getDingBank());
      }
    }
  }, []);

  const handleFinalizeSummary = useCallback(() => {
    gameAudio.unlock();
    gameAudio.playUiClick();
    engineRef.current?.finalizeSummary();
  }, []);

  const handleSelectRunner = useCallback((next: RunnerId) => {
    gameAudio.unlock();
    gameAudio.playCharacterSelect(next);
    setRunner(next);
    updateRunnerPreference(next);
    engineRef.current?.setRunner(next);
  }, []);

  const handleToggleMusic = useCallback(() => {
    gameAudio.unlock();
    const next = !musicEnabled;
    setMusicEnabled(next);
    gameAudio.setMusicEnabled(next);
    updateMusicPreference(next);
    gameAudio.playToggle(next);
  }, [musicEnabled]);

  const handlePauseToggle = useCallback(() => {
    gameAudio.unlock();
    if (phaseRef.current === 'playing') {
      gameAudio.playPopupOpen();
    } else if (phaseRef.current === 'paused') {
      gameAudio.playPopupClose();
    }
    engineRef.current?.togglePause();
  }, []);

  const handleMenu = useCallback(() => {
    gameAudio.unlock();
    gameAudio.playPopupClose();
    gameAudio.stopWind();
    setCountdown(null);
    setSummary(null);
    if (engineRef.current) {
      setDingBank(engineRef.current.getDingBank());
    }
    engineRef.current?.returnToMenu();
  }, []);

  // Safely unlock AudioContext & start wings.mp3 immediately on the very first user gesture anywhere
  useEffect(() => {
    const handleFirstGesture = () => {
      gameAudio.unlock();
      if (!gameAudio.isMusicEnabled() || gameAudio.isMusicPlaying()) {
        window.removeEventListener('pointerdown', handleFirstGesture);
        window.removeEventListener('touchstart', handleFirstGesture);
        window.removeEventListener('click', handleFirstGesture);
      }
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('click', handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('click', handleFirstGesture);
    };
  }, []);

  // Safely release flight thrust & mute/resume audio on app switch / blur / visibility loss
  useEffect(() => {
    const clearHeld = () => {
      engineRef.current?.setHolding(false);
    };
    const handleVisibility = () => {
      engineRef.current?.setHolding(false);
      gameAudio.setTabHidden(document.hidden);
    };
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // 100% mobile-first unified touch / pointer hold-to-fly on playfield
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    gameAudio.unlock();
    engineRef.current?.setHolding(true);
  }, []);

  const handlePointerUp = useCallback(() => {
    engineRef.current?.setHolding(false);
  }, []);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#132238]"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Isolated full-viewport game canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="Hoamind Wind Runners game canvas"
        className="block w-full h-full touch-none"
      />

      {phase === 'title' && (
        <MainMenu
          bestScore={bestScore}
          bestDistance={bestDistance}
          dingBank={dingBank}
          musicEnabled={musicEnabled}
          isFullscreen={isFullscreen}
          locale={locale}
          assetProgress={assetProgress}
          onToggleMusic={handleToggleMusic}
          onToggleFullscreen={handleToggleFullscreen}
          onToggleLocale={handleToggleLocale}
          onOpenRules={() => {
            gameAudio.unlock();
            gameAudio.playPopupOpen();
            setRulesOpen(true);
          }}
          onLaunch={handleOpenSelect}
        />
      )}

      {phase === 'select' && (
        <CharacterSelectScreen
          runner={runner}
          musicEnabled={musicEnabled}
          isFullscreen={isFullscreen}
          locale={locale}
          onSelectRunner={handleSelectRunner}
          onToggleMusic={handleToggleMusic}
          onToggleFullscreen={handleToggleFullscreen}
          onToggleLocale={handleToggleLocale}
          onBack={handleMenu}
          onPlay={handleLaunch}
        />
      )}

      {rulesOpen && (
        <RulesModal
          locale={locale}
          onClose={() => {
            gameAudio.playPopupClose();
            setRulesOpen(false);
          }}
        />
      )}

      {(phase === 'playing' || phase === 'countdown') && (
        <Hud
          hud={hud}
          musicEnabled={musicEnabled}
          isFullscreen={isFullscreen}
          locale={locale}
          onToggleLocale={handleToggleLocale}
          onToggleMusic={handleToggleMusic}
          onToggleFullscreen={handleToggleFullscreen}
          onPause={handlePauseToggle}
        />
      )}

      {countdown !== null && (phase === 'countdown' || phase === 'playing') && (
        <CountdownOverlay value={countdown} locale={locale} />
      )}

      {phase === 'paused' && (
        <PauseModal
          musicEnabled={musicEnabled}
          isFullscreen={isFullscreen}
          locale={locale}
          onToggleLocale={handleToggleLocale}
          onResume={handlePauseToggle}
          onRestart={handleLaunch}
          onCharacterSelect={handleOpenSelect}
          onToggleMusic={handleToggleMusic}
          onToggleFullscreen={handleToggleFullscreen}
          onHome={handleMenu}
        />
      )}

      {(phase === 'revive' || phase === 'gameover') && summary && (
        <GameOverModal
          mode={phase}
          summary={summary}
          locale={locale}
          onToggleLocale={handleToggleLocale}
          onRevive={handleRevive}
          onFinalizeSummary={handleFinalizeSummary}
          onPlayAgain={handleLaunch}
          onHome={handleMenu}
        />
      )}

      {/* Landscape-exclusive guard overlay for portrait viewports */}
      {!isLandscape && (
        <RotateOverlay locale={locale} onRequestFullscreen={handleToggleFullscreen} />
      )}
    </div>
  );
}
