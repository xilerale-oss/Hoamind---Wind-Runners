import { REVIVE_CONFIG, type Locale, type RunnerId, type StoredProgress } from './types';

const STORAGE_KEY = 'hoamind_wind_runners_v2';

const DEFAULT_PROGRESS: StoredProgress = {
  bestScore: 0,
  bestDistance: 0,
  dingBank: REVIVE_CONFIG.WELCOME_DING_BANK,
  runner: 'pampi',
  musicEnabled: true,
  locale: 'en',
};

export function loadProgress(): StoredProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<StoredProgress>;
    return {
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
          ? Math.max(0, Math.floor(parsed.bestScore))
          : 0,
      bestDistance:
        typeof parsed.bestDistance === 'number' && Number.isFinite(parsed.bestDistance)
          ? Math.max(0, Math.floor(parsed.bestDistance))
          : 0,
      dingBank:
        typeof parsed.dingBank === 'number' && Number.isFinite(parsed.dingBank)
          ? Math.max(0, Math.floor(parsed.dingBank))
          : REVIVE_CONFIG.WELCOME_DING_BANK,
      runner: parsed.runner === 'jonsi' ? 'jonsi' : 'pampi',
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      locale: parsed.locale === 'vn' ? 'vn' : 'en',
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(next: StoredProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors silently in restricted browsing modes
  }
}

export function updateRunnerPreference(runner: RunnerId): StoredProgress {
  const cur = loadProgress();
  const next = { ...cur, runner };
  saveProgress(next);
  return next;
}

export function updateMusicPreference(musicEnabled: boolean): StoredProgress {
  const cur = loadProgress();
  const next = { ...cur, musicEnabled };
  saveProgress(next);
  return next;
}

export function updateLocalePreference(locale: Locale): StoredProgress {
  const cur = loadProgress();
  const next = { ...cur, locale };
  saveProgress(next);
  return next;
}
