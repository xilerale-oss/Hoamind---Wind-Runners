import { ASSET_PATHS, type RunnerId } from './types';

export interface GameSprites {
  bg: HTMLImageElement | null;
  flowers: HTMLImageElement | null;
  pampiRun: HTMLImageElement | null;
  pampiAir: HTMLImageElement | null;
  jonsiRun: HTMLImageElement | null;
  jonsiAir: HTMLImageElement | null;
  ground_start_gate: HTMLImageElement | null;
  ground_mid_ruins: HTMLImageElement | null;
  ground_end_right_gap: HTMLImageElement | null;
  ground_start_left_gap: HTMLImageElement | null;
  sheet_archway_tower_bridge: HTMLImageElement | null;
  sheet_low_brazier_pedestal_brazier: HTMLImageElement | null;
  sheet_house: HTMLImageElement | null;
  tier1Ready: boolean;
  tier2Ready: boolean;
  loaded: boolean;
}

export interface SpriteProgressInfo {
  loaded: number;
  total: number;
  tier1Ready: boolean;
  tier2Ready: boolean;
}

type ProgressListener = (info: SpriteProgressInfo) => void;

const imageCache = new Map<string, HTMLImageElement>();
const inFlight = new Map<string, Promise<HTMLImageElement>>();

let cachedSprites: GameSprites = {
  bg: null,
  flowers: null,
  pampiRun: null,
  pampiAir: null,
  jonsiRun: null,
  jonsiAir: null,
  ground_start_gate: null,
  ground_mid_ruins: null,
  ground_end_right_gap: null,
  ground_start_left_gap: null,
  sheet_archway_tower_bridge: null,
  sheet_low_brazier_pedestal_brazier: null,
  sheet_house: null,
  tier1Ready: false,
  tier2Ready: false,
  loaded: false,
};

let loadAllPromise: Promise<GameSprites> | null = null;
const progressListeners = new Set<ProgressListener>();
let loadedCount = 0;
const TOTAL_IMAGES = 13;

function notifyProgress(): void {
  const info: SpriteProgressInfo = {
    loaded: loadedCount,
    total: TOTAL_IMAGES,
    tier1Ready: cachedSprites.tier1Ready,
    tier2Ready: cachedSprites.tier2Ready,
  };
  progressListeners.forEach((cb) => cb(info));
}

export function subscribeSpriteProgress(listener: ProgressListener): () => void {
  progressListeners.add(listener);
  listener({
    loaded: loadedCount,
    total: TOTAL_IMAGES,
    tier1Ready: cachedSprites.tier1Ready,
    tier2Ready: cachedSprites.tier2Ready,
  });
  return () => {
    progressListeners.delete(listener);
  };
}

function loadImg(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing) return Promise.resolve(existing);
  const pending = inFlight.get(src);
  if (pending) return pending;

  const p = new Promise<HTMLImageElement>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      imageCache.set(src, img);
      inFlight.delete(src);
      loadedCount = Math.min(TOTAL_IMAGES, loadedCount + 1);
      notifyProgress();
      resolve(img);
    };
    img.onload = done;
    img.onerror = done;
    img.src = src;
  });

  inFlight.set(src, p);
  return p;
}

export function getCachedSprites(): GameSprites | null {
  return cachedSprites;
}

/**
 * Tier 1 startup loader: loads ONLY the essential title-screen assets first
 * (backdrop, ground_start_gate, flowers, selected runner sprites) so the UI
 * and canvas paint cleanly right away.
 * Tier 2 (remaining ground strips, structures, braziers, house, alternate runner)
 * streams non-blocking in the background immediately after.
 */
export function loadTieredSprites(
  selectedRunner: RunnerId = 'pampi',
  onTier1Ready?: (sprites: GameSprites) => void,
): Promise<GameSprites> {
  if (cachedSprites.loaded) {
    onTier1Ready?.(cachedSprites);
    return Promise.resolve(cachedSprites);
  }
  if (loadAllPromise) {
    if (cachedSprites.tier1Ready) {
      onTier1Ready?.(cachedSprites);
    }
    return loadAllPromise;
  }

  const selRunKey = selectedRunner === 'pampi' ? 'pampiRun' : 'jonsiRun';
  const selAirKey = selectedRunner === 'pampi' ? 'pampiAir' : 'jonsiAir';
  const altRunKey = selectedRunner === 'pampi' ? 'jonsiRun' : 'pampiRun';
  const altAirKey = selectedRunner === 'pampi' ? 'jonsiAir' : 'pampiAir';

  const tier1Entries: Array<[keyof Omit<GameSprites, 'tier1Ready' | 'tier2Ready' | 'loaded'>, string]> = [
    ['bg', ASSET_PATHS.bg],
    ['ground_start_gate', ASSET_PATHS.ground_start_gate],
    ['flowers', ASSET_PATHS.flowers],
    [selRunKey, ASSET_PATHS[selRunKey]],
    [selAirKey, ASSET_PATHS[selAirKey]],
  ];

  const tier2Entries: Array<[keyof Omit<GameSprites, 'tier1Ready' | 'tier2Ready' | 'loaded'>, string]> = [
    ['ground_mid_ruins', ASSET_PATHS.ground_mid_ruins],
    ['ground_end_right_gap', ASSET_PATHS.ground_end_right_gap],
    ['ground_start_left_gap', ASSET_PATHS.ground_start_left_gap],
    ['sheet_archway_tower_bridge', ASSET_PATHS.sheet_archway_tower_bridge],
    ['sheet_low_brazier_pedestal_brazier', ASSET_PATHS.sheet_low_brazier_pedestal_brazier],
    ['sheet_house', ASSET_PATHS.sheet_house],
    [altRunKey, ASSET_PATHS[altRunKey]],
    [altAirKey, ASSET_PATHS[altAirKey]],
  ];

  const assignEntry = (
    key: keyof Omit<GameSprites, 'tier1Ready' | 'tier2Ready' | 'loaded'>,
    url: string,
  ): Promise<void> =>
    loadImg(url).then((img) => {
      cachedSprites[key] = img;
    });

  loadAllPromise = Promise.all(tier1Entries.map(([k, url]) => assignEntry(k, url)))
    .then(() => {
      cachedSprites.tier1Ready = true;
      notifyProgress();
      onTier1Ready?.(cachedSprites);
      return Promise.all(tier2Entries.map(([k, url]) => assignEntry(k, url)));
    })
    .then(() => {
      cachedSprites.tier2Ready = true;
      cachedSprites.loaded = true;
      notifyProgress();
      return cachedSprites;
    });

  return loadAllPromise;
}

/** Backwards-compatible helper used by existing callers */
export function loadAllSprites(selectedRunner: RunnerId = 'pampi'): Promise<GameSprites> {
  return loadTieredSprites(selectedRunner);
}
