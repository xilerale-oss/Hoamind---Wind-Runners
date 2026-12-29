/**
 * Safe fullscreen & landscape orientation lock helpers for mobile browsers,
 * WebViews, and embedded iframes (never throws or silently breaks gameplay).
 */

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableOrientation {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
  unlock?: () => void;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isLandscapeViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= window.innerHeight;
}

export async function tryEnterFullscreenAndLandscape(): Promise<{
  fullscreen: boolean;
  landscape: boolean;
}> {
  let fullscreen = isFullscreenActive();
  const root = document.documentElement as WebkitElement;

  if (!fullscreen) {
    try {
      if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
        fullscreen = true;
      } else if (typeof root.webkitRequestFullscreen === 'function') {
        await root.webkitRequestFullscreen();
        fullscreen = true;
      }
    } catch {
      fullscreen = isFullscreenActive();
    }
  }

  try {
    const orientation = (screen as unknown as { orientation?: LockableOrientation }).orientation;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is unsupported or blocked in desktop/iframe/iOS Safari
  }

  return {
    fullscreen: isFullscreenActive(),
    landscape: isLandscapeViewport(),
  };
}

export async function toggleFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  if (isFullscreenActive()) {
    try {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore exit rejection
    }
    return isFullscreenActive();
  }
  const res = await tryEnterFullscreenAndLandscape();
  return res.fullscreen;
}
