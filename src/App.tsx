import { useCallback, useEffect, useRef, useState } from 'react';
import { CountdownOverlay } from './components/CountdownOverlay';
import { GameOverModal } from './components/GameOverModal';
import { Hud } from './components/Hud';
import { MainMenu } from './components/MainMenu';
import { PauseModal } from './components/PauseModal';
import { RotateOverlay } from './components/RotateOverlay';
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
  updateMusicPreference,
  updateRunnerPreference,
} from './game/storage';
import type { GamePhase, HudSnapshot, RunSummary, RunnerId } from './game/types';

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
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WindRunnersEngine | null>(null);
  const phaseRef = useRef<GamePhase>('title');

  const [phase, setPhase] = useState<GamePhase>('title');
  const [countdown, setCountdown] = useState<3 | 2 | 1 | 0 | null>(null);
  const [runner, setRunner] = useState<RunnerId>(() => loadProgress().runner);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => loadProgress().musicEnabled);
  const [bestScore, setBestScore] = useState<number>(() => loadProgress().bestScore);
  const [bestDistance, setBestDistance] = useState<number>(() => loadProgress().bestDistance);
  const [dingBank, setDingBank] = useState<number>(() => loadProgress().dingBank);
  const [hud, setHud] = useState<HudSnapshot>(() => makeInitialHud());
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());
  const [isLandscape, setIsLandscape] = useState<boolean>(() => isLandscapeViewport());

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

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
    gameAudio.playUiClick();
    const active = await toggleFullscreen();
    setIsFullscreen(active);
    setIsLandscape(isLandscapeViewport());
  }, []);

  const handleLaunch = useCallback(async () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    gameAudio.unlock();
    gameAudio.playUiClick();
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
    gameAudio.playUiClick();
    setRunner(next);
    updateRunnerPreference(next);
    engineRef.current?.setRunner(next);
  }, []);

  const handleSwitchRunnerAndPlay = useCallback(async () => {
    const next: RunnerId = runner === 'pampi' ? 'jonsi' : 'pampi';
    gameAudio.unlock();
    gameAudio.playUiClick();
    const res = await tryEnterFullscreenAndLandscape();
    setIsFullscreen(res.fullscreen);
    setIsLandscape(res.landscape);
    setRunner(next);
    updateRunnerPreference(next);
    engineRef.current?.setRunner(next);
    setSummary(null);
    engineRef.current?.startRun();
  }, [runner]);

  const handleToggleMusic = useCallback(() => {
    gameAudio.unlock();
    setMusicEnabled((prev) => {
      const next = !prev;
      gameAudio.setMusicEnabled(next);
      updateMusicPreference(next);
      gameAudio.playUiClick();
      return next;
    });
  }, []);

  const handlePauseToggle = useCallback(() => {
    gameAudio.unlock();
    gameAudio.playUiClick();
    engineRef.current?.togglePause();
  }, []);

  const handleMenu = useCallback(() => {
    gameAudio.unlock();
    gameAudio.playUiClick();
    gameAudio.stopWind();
    setCountdown(null);
    setSummary(null);
    if (engineRef.current) {
      setDingBank(engineRef.current.getDingBank());
    }
    engineRef.current?.returnToMenu();
  }, []);

  // Safely release flight thrust on app switch / blur / visibility loss
  useEffect(() => {
    const clearHeld = () => {
      engineRef.current?.setHolding(false);
    };
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);
    return () => {
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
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
          runner={runner}
          bestScore={bestScore}
          bestDistance={bestDistance}
          dingBank={dingBank}
          musicEnabled={musicEnabled}
          isFullscreen={isFullscreen}
          onSelectRunner={handleSelectRunner}
          onToggleMusic={handleToggleMusic}
          onToggleFullscreen={handleToggleFullscreen}
          onLaunch={handleLaunch}
        />
      )}

      {(phase === 'playing' || phase === 'countdown') && (
        <Hud
          hud={hud}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onPause={handlePauseToggle}
        />
      )}

      {countdown !== null && (phase === 'countdown' || phase === 'playing') && (
        <CountdownOverlay value={countdown} />
      )}

      {phase === 'paused' && (
        <PauseModal
          musicEnabled={musicEnabled}
          isFullscreen={isFullscreen}
          onResume={handlePauseToggle}
          onRestart={handleLaunch}
          onToggleMusic={handleToggleMusic}
          onToggleFullscreen={handleToggleFullscreen}
          onMenu={handleMenu}
        />
      )}

      {(phase === 'revive' || phase === 'gameover') && summary && (
        <GameOverModal
          mode={phase}
          summary={summary}
          onRevive={handleRevive}
          onFinalizeSummary={handleFinalizeSummary}
          onPlayAgain={handleLaunch}
          onSwitchRunner={handleSwitchRunnerAndPlay}
          onMenu={handleMenu}
        />
      )}

      {/* Landscape-exclusive guard overlay for portrait viewports */}
      {!isLandscape && (
        <RotateOverlay onRequestFullscreen={handleToggleFullscreen} />
      )}
    </div>
  );
}
