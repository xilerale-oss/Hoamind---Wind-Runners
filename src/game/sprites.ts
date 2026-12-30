import { ASSET_PATHS } from './types';

export interface GameSprites {
  bg: HTMLImageElement;
  flowers: HTMLImageElement;
  pampiRun: HTMLImageElement;
  pampiAir: HTMLImageElement;
  jonsiRun: HTMLImageElement;
  jonsiAir: HTMLImageElement;
  ground_start_gate: HTMLImageElement;
  ground_mid_ruins: HTMLImageElement;
  ground_end_right_gap: HTMLImageElement;
  ground_start_left_gap: HTMLImageElement;
  sheet_archway_tower_bridge: HTMLImageElement;
  sheet_low_brazier_pedestal_brazier: HTMLImageElement;
  sheet_house: HTMLImageElement;
  loaded: boolean;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    img.src = src;
  });
}

let cachedSprites: GameSprites | null = null;
let loadPromise: Promise<GameSprites> | null = null;

export function getCachedSprites(): GameSprites | null {
  return cachedSprites;
}

export function loadAllSprites(): Promise<GameSprites> {
  if (cachedSprites) return Promise.resolve(cachedSprites);
  if (loadPromise) return loadPromise;

  loadPromise = Promise.all([
    loadImg(ASSET_PATHS.bg),
    loadImg(ASSET_PATHS.flowers),
    loadImg(ASSET_PATHS.pampiRun),
    loadImg(ASSET_PATHS.pampiAir),
    loadImg(ASSET_PATHS.jonsiRun),
    loadImg(ASSET_PATHS.jonsiAir),
    loadImg(ASSET_PATHS.ground_start_gate),
    loadImg(ASSET_PATHS.ground_mid_ruins),
    loadImg(ASSET_PATHS.ground_end_right_gap),
    loadImg(ASSET_PATHS.ground_start_left_gap),
    loadImg(ASSET_PATHS.sheet_archway_tower_bridge),
    loadImg(ASSET_PATHS.sheet_low_brazier_pedestal_brazier),
    loadImg(ASSET_PATHS.sheet_house),
  ]).then(
    ([
      bg,
      flowers,
      pampiRun,
      pampiAir,
      jonsiRun,
      jonsiAir,
      ground_start_gate,
      ground_mid_ruins,
      ground_end_right_gap,
      ground_start_left_gap,
      sheet_archway_tower_bridge,
      sheet_low_brazier_pedestal_brazier,
      sheet_house,
    ]) => {
      cachedSprites = {
        bg,
        flowers,
        pampiRun,
        pampiAir,
        jonsiRun,
        jonsiAir,
        ground_start_gate,
        ground_mid_ruins,
        ground_end_right_gap,
        ground_start_left_gap,
        sheet_archway_tower_bridge,
        sheet_low_brazier_pedestal_brazier,
        sheet_house,
        loaded: true,
      };
      return cachedSprites;
    },
  );

  return loadPromise;
}
