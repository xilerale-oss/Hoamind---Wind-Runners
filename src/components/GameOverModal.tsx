import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Home,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Tv,
  Users,
} from 'lucide-react';
import type { RunSummary } from '../game/types';
import { ChamferButton } from './ChamferButton';
import { FlowerSpriteIcon, RunnerPortrait } from './SpriteCropImg';

interface GameOverModalProps {
  mode: 'revive' | 'gameover';
  summary: RunSummary;
  onRevive: () => void;
  onFinalizeSummary: () => void;
  onPlayAgain: () => void;
  onSwitchRunner: () => void;
  onMenu: () => void;
  /** Optional rewarded-ad hook for future integration */
  onRequestRewardedAd?: () => Promise<boolean>;
}

const FAIL_LABELS: Record<NonNullable<RunSummary['failReason']>, string> = {
  brazier: 'Singed by a brazier',
  watchtower: 'Struck a watchtower',
  archway: 'Clipped the archway roof',
  gate: 'Blocked by a spiked gate',
  arrow: 'Struck by a violet beam',
  gap: 'Fell off the wall',
};

function useCountUp(target: number, durationMs = 720, triggerKey: string): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || target === 0) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    };
    setValue(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, triggerKey]);

  return value;
}

export function GameOverModal({
  mode,
  summary,
  onRevive,
  onFinalizeSummary,
  onPlayAgain,
  onSwitchRunner,
  onMenu,
  onRequestRewardedAd,
}: GameOverModalProps) {
  const [adPending, setAdPending] = useState(false);

  const animKey = `${mode}-${summary.distanceMeters}-${summary.finalScore}-${summary.revivesUsed}`;
  const animDist = useCountUp(summary.distanceMeters, 620, animKey);
  const animDistScore = useCountUp(summary.distanceScore, 620, animKey);
  const animBlue = useCountUp(summary.blueCount, 540, animKey);
  const animBlueScore = useCountUp(summary.blueScore, 620, animKey);
  const animViolet = useCountUp(summary.violetCount, 540, animKey);
  const animVioletScore = useCountUp(summary.violetScore, 620, animKey);
  const animGold = useCountUp(summary.goldCount, 540, animKey);
  const animGoldScore = useCountUp(summary.goldScore, 620, animKey);
  const animFlowerScore = useCountUp(summary.flowerScore, 700, animKey);
  const animFinalScore = useCountUp(summary.finalScore, 820, animKey);

  const nextRunnerLabel = summary.runner === 'pampi' ? 'Jonsi' : 'Pampi';
  const multBonusPoints = Math.max(0, summary.finalScore - summary.rawSubtotal);
  const animMultBonus = useCountUp(multBonusPoints, 820, animKey);
  const revivesLeft = Math.max(0, summary.maxRevives - summary.revivesUsed);
  const isReviveMode = mode === 'revive';

  const handleRewardedAd = async () => {
    if (!onRequestRewardedAd || adPending) return;
    setAdPending(true);
    try {
      const granted = await onRequestRewardedAd();
      if (granted) onRevive();
    } finally {
      setAdPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#09111f]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
    >
      <div className="stone-frame-gold chamfer-lg w-full max-w-xl max-h-[94vh] overflow-y-auto">
        <div className="stone-inner chamfer-lg px-5 py-5 sm:px-7 sm:py-6 flex flex-col gap-4">
          {/* Header with fail-broken portrait */}
          <div className="flex items-center justify-between gap-4 border-b border-[#f4c430]/25 pb-3.5">
            <div className="flex items-center gap-3.5">
              <div className="stone-frame-steel chamfer-sm shrink-0">
                <div className="stone-inner chamfer-sm p-1.5 flex items-center justify-center bg-[#14233b]">
                  <RunnerPortrait runner={summary.runner} pose="fail" size={56} />
                </div>
              </div>
              <div className="flex flex-col">
                <h2
                  id="summary-modal-title"
                  className="title-carved text-2xl sm:text-3xl font-bold leading-tight"
                >
                  {isReviveMode ? 'Wing Broken' : 'Run Complete'}
                </h2>
                <span className="font-ui text-xs uppercase tracking-[0.12em] text-[#b4c7da]">
                  {summary.failReason ? FAIL_LABELS[summary.failReason] : 'Wing broken'}
                </span>
              </div>
            </div>

            {summary.isNewBestScore && (
              <div className="stone-frame-gold chamfer-sm shrink-0">
                <div className="stone-inner chamfer-sm px-2.5 py-1 flex items-center gap-1.5 bg-[#462f0b]">
                  <Trophy className="w-3.5 h-3.5 text-[#ffe07d]" aria-hidden="true" />
                  <span className="font-ui text-[10px] font-bold uppercase tracking-[0.12em] text-[#ffe07d]">
                    New Record
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Primary Distance & Score Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#0e1b2f] border border-[#2d6f89]/60 chamfer-sm px-4 py-2.5 flex flex-col">
              <span className="font-ui text-[10px] uppercase tracking-[0.14em] text-[#9fb8d1] flex items-center justify-between gap-2">
                <span>Distance</span>
                {summary.isNewBestDistance && (
                  <span className="text-[#ffe07d] font-bold">New Best</span>
                )}
              </span>
              <span className="font-num font-bold text-2xl text-[#f4f1e6]">
                {animDist.toLocaleString()}
                <span className="text-sm text-[#a6bfd6] ml-0.5">m</span>
              </span>
              <span className="font-num text-[11px] text-[#88a4be]">
                +{animDistScore.toLocaleString()} pts
              </span>
            </div>

            <div className="bg-[#1b1230] border border-[#8a6be8]/60 chamfer-sm px-4 py-2.5 flex flex-col">
              <span className="font-ui text-[10px] uppercase tracking-[0.14em] text-[#c7b3ff]">
                {isReviveMode ? 'Provisional Score' : 'Final Score'}
              </span>
              <span className="font-num font-bold text-2xl text-[#ffe07d]">
                {animFinalScore.toLocaleString()}
              </span>
              <span className="font-num text-[11px] text-[#b4a1e0]">
                Best {summary.bestScore.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Flower Collection Breakdown */}
          <div className="bg-[#101e33] border border-[#f4c430]/20 chamfer-sm px-4 py-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-[#b5c7d9] font-ui">
              <span>Flowers Collected ({summary.totalFlowers})</span>
              <span className="font-num text-[#ffe07d]">
                +{animFlowerScore.toLocaleString()} Dings
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#142842] chamfer-sm px-2.5 py-2 flex items-center gap-2">
                <FlowerSpriteIcon type="blue" size={28} />
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="font-ui text-[10px] uppercase text-[#8fd9ff]">Blue ×10</span>
                  <span className="font-num font-bold text-sm text-[#f4f1e6]">{animBlue}</span>
                  <span className="font-num text-[10px] text-[#9eb9d1]">
                    +{animBlueScore.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="bg-[#23193e] chamfer-sm px-2.5 py-2 flex items-center gap-2">
                <FlowerSpriteIcon type="violet" size={28} />
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="font-ui text-[10px] uppercase text-[#c7a8ff]">Violet ×100</span>
                  <span className="font-num font-bold text-sm text-[#f4f1e6]">{animViolet}</span>
                  <span className="font-num text-[10px] text-[#b6a1db]">
                    +{animVioletScore.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="bg-[#34260e] chamfer-sm px-2.5 py-2 flex items-center gap-2">
                <FlowerSpriteIcon type="gold" size={28} />
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="font-ui text-[10px] uppercase text-[#ffe07d]">Gold ×10k</span>
                  <span className="font-num font-bold text-sm text-[#ffe07d]">{animGold}</span>
                  <span className="font-num text-[10px] text-[#e0c47a]">
                    +{animGoldScore.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Multiplier Breakdown */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-ui px-1">
            <div className="flex items-center gap-2 text-[#b9cde0]">
              <span>Multiplier:</span>
              <span className="font-num font-bold text-[#d5c2ff]">
                {summary.multiplier.total.toFixed(2).replace(/\.?0+$/, '')}×
              </span>
              <span className="text-[#8ba6bf]">
                (1.00 + {summary.multiplier.distanceBonus.toFixed(2)} dist +{' '}
                {summary.multiplier.streakBonus.toFixed(2)} streak)
              </span>
            </div>
            <span className="font-num font-semibold text-[#ffe07d]">
              +{animMultBonus.toLocaleString()} bonus
            </span>
          </div>

          {/* Revive Strip (pre-finalization) vs Banked Dings & Final Actions */}
          {isReviveMode ? (
            <div className="flex flex-col gap-3 pt-1">
              <div className="bg-[#21190c] border border-[#f4c430]/55 chamfer-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#ffe07d] shrink-0" aria-hidden="true" />
                  <span className="font-ui text-xs uppercase tracking-[0.12em] text-[#e9d59b]">
                    Ding Bank:{' '}
                    <strong className="font-num text-[#ffe07d] text-sm">
                      {summary.dingBank.toLocaleString()}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-[0.12em] text-[#c7d7e6]">
                  <Shield className="w-3.5 h-3.5 text-[#ffe07d]" aria-hidden="true" />
                  <span>
                    Revives Left:{' '}
                    <strong className="font-num text-[#fff2c2]">
                      {revivesLeft}/{summary.maxRevives}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                      ? `Revive Here · ${summary.nextReviveCost} Dings`
                      : 'No Revives Left'}
                  </span>
                </ChamferButton>

                {onRequestRewardedAd ? (
                  <ChamferButton
                    variant="violet"
                    size="lg"
                    disabled={adPending}
                    onClick={handleRewardedAd}
                    className="w-full"
                  >
                    <Tv className="w-4 h-4" aria-hidden="true" />
                    <span>{adPending ? 'Loading...' : 'Watch Ad to Revive'}</span>
                  </ChamferButton>
                ) : (
                  <ChamferButton
                    variant="steel"
                    size="lg"
                    onClick={onFinalizeSummary}
                    className="w-full"
                  >
                    <span>Skip &amp; Bank Dings</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </ChamferButton>
                )}
              </div>

              {onRequestRewardedAd && (
                <ChamferButton
                  variant="steel"
                  size="sm"
                  onClick={onFinalizeSummary}
                  className="w-full"
                >
                  <span>Skip &amp; View Summary</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </ChamferButton>
              )}

              {!summary.canAffordRevive && summary.nextReviveCost !== null && (
                <p className="text-center font-ui text-xs text-[#e3a88a]">
                  Need {(summary.nextReviveCost - summary.dingBank).toLocaleString()} more Dings to
                  revive — banking +{summary.flowerScore.toLocaleString()} Dings on summary.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-1">
              <div className="bg-[#122238] border border-[#f4c430]/35 chamfer-sm px-4 py-2 flex items-center justify-between gap-2 text-xs font-ui">
                <span className="text-[#b8cee0] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#ffe07d]" aria-hidden="true" />
                  <span>Banked +{summary.flowerScore.toLocaleString()} Dings</span>
                </span>
                <span className="font-num font-bold text-[#ffe07d]">
                  Total: {summary.dingBank.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <ChamferButton
                  variant="gold"
                  size="md"
                  data-start="true"
                  onClick={onPlayAgain}
                  className="w-full"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Play Again</span>
                </ChamferButton>

                <ChamferButton
                  variant="violet"
                  size="md"
                  onClick={onSwitchRunner}
                  className="w-full"
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                  <span>Play {nextRunnerLabel}</span>
                </ChamferButton>

                <ChamferButton variant="steel" size="md" onClick={onMenu} className="w-full">
                  <Home className="w-4 h-4" aria-hidden="true" />
                  <span>Menu</span>
                </ChamferButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
