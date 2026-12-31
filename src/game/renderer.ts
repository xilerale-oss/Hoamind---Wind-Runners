import { getCachedSprites } from './sprites';
import {
  GROUND_ART,
  MAP_CROPS,
  SPRITE_CROPS,
  WORLD,
  type ArrowRay,
  type ArrowWarning,
  type AuraPortal,
  type DecorElement,
  type Flower,
  type GroundSegment,
  type Obstacle,
  type Particle,
  type PlayerState,
  type RunnerId,
  type ScorePopup,
  type SpriteCrop,
} from './types';

export interface RenderSceneState {
  scrollDist: number;
  time: number;
  runner: RunnerId;
  player: PlayerState;
  segments: GroundSegment[];
  decor: DecorElement[];
  obstacles: Obstacle[];
  arrows: ArrowRay[];
  warnings: ArrowWarning[];
  flowers: Flower[];
  auraPortals: AuraPortal[];
  particles: Particle[];
  popups: ScorePopup[];
  shakeX: number;
  shakeY: number;
  hitFlash: number;
  crashVignette: number;
  showMenuDemo: boolean;
}


let cachedSkyGrad: CanvasGradient | null = null;
let cachedMistGrad: CanvasGradient | null = null;
let cachedForCtx: CanvasRenderingContext2D | null = null;
let seamlessBgCanvas: HTMLCanvasElement | null = null;
let seamlessBgReady = false;

function ensureGradients(ctx: CanvasRenderingContext2D): void {
  if (cachedForCtx === ctx && cachedSkyGrad) return;
  cachedForCtx = ctx;
  const h = WORLD.HEIGHT;
  const gy = WORLD.GROUND_Y;

  cachedSkyGrad = ctx.createLinearGradient(0, 0, 0, h);
  cachedSkyGrad.addColorStop(0, '#2a2a4f');
  cachedSkyGrad.addColorStop(0.32, '#5a436e');
  cachedSkyGrad.addColorStop(0.58, '#c77f59');
  cachedSkyGrad.addColorStop(0.75, '#f6ca73');
  cachedSkyGrad.addColorStop(1, '#e8e2d8');

  cachedMistGrad = ctx.createLinearGradient(0, gy - 120, 0, h);
  cachedMistGrad.addColorStop(0, 'rgba(255, 232, 184, 0)');
  cachedMistGrad.addColorStop(0.45, 'rgba(255, 236, 200, 0.20)');
  cachedMistGrad.addColorStop(0.85, 'rgba(232, 224, 212, 0.36)');
  cachedMistGrad.addColorStop(1, 'rgba(210, 204, 198, 0.50)');
}

/** Pre-baked seamless horizontal mountain valley texture (narrow 8% edge crossfade, zero ghost peaks) */
function getSeamlessBg(img: HTMLImageElement): HTMLCanvasElement | null {
  if (seamlessBgReady) return seamlessBgCanvas;
  if (!img || !img.complete || img.naturalWidth === 0) return null;

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const blendW = Math.round(w * 0.08);
  const outW = w - blendW;

  const c = document.createElement('canvas');
  c.width = outW;
  c.height = h;
  const cx = c.getContext('2d');
  if (!cx) return null;

  cx.drawImage(img, blendW, 0, outW, h, 0, 0, outW, h);

  const fade = document.createElement('canvas');
  fade.width = blendW;
  fade.height = h;
  const fx = fade.getContext('2d');
  if (fx) {
    fx.drawImage(img, 0, 0, blendW, h, 0, 0, blendW, h);
    fx.globalCompositeOperation = 'destination-in';
    const alphaGrad = fx.createLinearGradient(0, 0, blendW, 0);
    alphaGrad.addColorStop(0, 'rgba(0,0,0,0)');
    alphaGrad.addColorStop(0.38, 'rgba(0,0,0,0.28)');
    alphaGrad.addColorStop(0.72, 'rgba(0,0,0,0.78)');
    alphaGrad.addColorStop(1, 'rgba(0,0,0,1)');
    fx.fillStyle = alphaGrad;
    fx.fillRect(0, 0, blendW, h);
    cx.drawImage(fade, outW - blendW, 0);
  }

  seamlessBgCanvas = c;
  seamlessBgReady = true;
  return seamlessBgCanvas;
}

function drawCrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  crop: SpriteCrop,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  if (!img || !img.complete || img.naturalWidth === 0) return;
  ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, dx, dy, dw, dh);
}

function drawParallaxBackground(ctx: CanvasRenderingContext2D, scrollDist: number, time: number): void {
  ensureGradients(ctx);
  const sprites = getCachedSprites();
  const w = WORLD.WIDTH;
  const h = WORLD.HEIGHT;

  ctx.fillStyle = cachedSkyGrad!;
  ctx.fillRect(0, 0, w, h);

  const bgTex = sprites?.bg ? getSeamlessBg(sprites.bg) : null;
  if (bgTex) {
    const drawW = Math.round(w * 1.12);
    const drawH = h;
    const offset = ((scrollDist * WORLD.PARALLAX_RATIO) % drawW + drawW) % drawW;
    for (let x = -offset; x < w; x += drawW) {
      ctx.drawImage(bgTex, Math.round(x), 0, drawW + 1, drawH);
    }
  }

  ctx.fillStyle = cachedMistGrad!;
  ctx.fillRect(0, WORLD.GROUND_Y - 120, w, h - (WORLD.GROUND_Y - 120));

  ctx.save();
  ctx.fillStyle = 'rgba(255, 244, 222, 0.12)';
  for (let i = 0; i < 4; i++) {
    const speed = 0.2 + (i % 2) * 0.08;
    const cw = 300 + (i % 3) * 80;
    const ch = 20 + (i % 2) * 8;
    const x = w - ((((scrollDist * speed) + i * 390) % (w + cw + 120)) - 60);
    const y = WORLD.GROUND_Y + 52 + (i % 3) * 28 + Math.sin(time * 0.6 + i) * 3;
    ctx.beginPath();
    ctx.ellipse(x + cw / 2, y, cw / 2, ch, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw all 4 illustrated ground strips & the wooden bridge sprite aligned strictly
 * flush to WORLD.GROUND_Y with exact edge snap (zero procedural rectangle walls).
 */
function drawGroundSegment(ctx: CanvasRenderingContext2D, seg: GroundSegment): void {
  const sprites = getCachedSprites();
  const x = Math.round(seg.x);
  const w = Math.round(seg.w);
  const gy = WORLD.GROUND_Y;

  if (x + w < -60 || x > WORLD.WIDTH + 60) return;

  if (seg.tileKind === 'bridge' || seg.isBridgeDeck) {
    const sheet = sprites?.sheet_archway_tower_bridge;
    if (sheet && sheet.complete && sheet.naturalWidth > 0) {
      const c = MAP_CROPS.bridge;
      const scaleY = GROUND_ART.BRIDGE_SCALE_Y;
      const drawH = Math.round(c.sh * scaleY);
      const drawY = Math.round(gy - c.deckOffsetFromTop * scaleY);
      ctx.drawImage(sheet, c.sx, c.sy, c.sw, c.sh, x - 6, drawY, w + 12, drawH);
    }
    return;
  }

  let img: HTMLImageElement | null | undefined;
  let crop: { sx: number; sy: number; sw: number; sh: number };
  let drawXOffset = 0;

  if (seg.tileKind === 'ground_start_gate') {
    img = sprites?.ground_start_gate;
    crop = MAP_CROPS.ground_start_gate;
  } else if (seg.tileKind === 'ground_end_right_gap') {
    img = sprites?.ground_end_right_gap;
    crop = MAP_CROPS.ground_end_right_gap;
  } else if (seg.tileKind === 'ground_start_left_gap') {
    img = sprites?.ground_start_left_gap;
    crop = MAP_CROPS.ground_start_left_gap;
    drawXOffset = -Math.round(7 * GROUND_ART.SCALE);
  } else {
    img = sprites?.ground_mid_ruins;
    crop = MAP_CROPS.ground_mid_ruins;
  }

  if (img && img.complete && img.naturalWidth > 0) {
    const s = GROUND_ART.SCALE;
    const drawW = Math.round(crop.sw * s);
    const drawH = Math.round(crop.sh * s);
    const drawY = Math.round(gy - GROUND_ART.WALK_LINE_Y * s);
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, x + drawXOffset, drawY, drawW + 1, drawH);
  }
}

/** Controlled warm flickering ambient glow (strictly visual, outside collision hitboxes) */
function drawBrazierGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  time: number,
  phase: number,
): void {
  const pulse = 1 + Math.sin(time * 8.5 + phase) * 0.1 + Math.sin(time * 17.3 + phase * 1.9) * 0.05;
  const r = radius * pulse;
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
  grad.addColorStop(0, 'rgba(255, 198, 92, 0.28)');
  grad.addColorStop(0.48, 'rgba(255, 128, 32, 0.13)');
  grad.addColorStop(1, 'rgba(255, 96, 16, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Animated brazier flame renderer decoupled from the stone bowl sprite:
 * organic horizontal wave sway, breathing vertical/horizontal scale, subtle embers,
 * and strictly controlled warm halo. Never affects collision hitboxes.
 */
function drawAnimatedBrazierFlame(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  crop: { sx: number; sy: number; sw: number; sh: number },
  x: number,
  y: number,
  w: number,
  h: number,
  splitFrac: number,
  time: number,
  phase: number,
  glowRadius: number,
): void {
  const flameSrcH = Math.round(crop.sh * splitFrac);
  const flameDstH = Math.round(h * splitFrac);
  const anchorX = x + w * 0.5;
  const anchorY = y + flameDstH;

  // Flickering organic sway & breathing scale (purely visual)
  const sway =
    Math.sin(time * 7.8 + phase) * 0.08 + Math.sin(time * 15.6 + phase * 2.1) * 0.035;
  const scaleX = 1 + Math.sin(time * 11.2 + phase * 1.3) * 0.065;
  const scaleY = 1 + Math.sin(time * 9.4 + phase * 0.7) * 0.11 + Math.cos(time * 18.1 + phase) * 0.04;

  // Controlled ambient glow behind animated flame
  drawBrazierGlow(ctx, anchorX + sway * 16, anchorY - flameDstH * 0.52, glowRadius, time, phase);

  // Render illustrated flame with bottom-center pivot so base stays flush on stone rim
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.transform(1, 0, sway, 1, 0, 0); // natural breeze shear at flame tip
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(sheet, crop.sx, crop.sy, crop.sw, flameSrcH, -w * 0.5, -flameDstH, w, flameDstH);
  ctx.restore();

  // Subtle living amber sparks drifting upward
  for (let s = 0; s < 2; s++) {
    const t = ((time * (0.95 + s * 0.25) + phase * 0.37 + s * 0.52) % 1);
    const sx = anchorX + Math.sin(t * 7 + phase + s * 2.4) * (w * 0.14) - t * 6;
    const sy = anchorY - flameDstH * 0.45 - t * (flameDstH * 0.9 + 10);
    const alpha = Math.sin(t * Math.PI) * 0.72;
    ctx.fillStyle = s === 0 ? `rgba(255, 224, 130, ${alpha})` : `rgba(255, 148, 48, ${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5 + (1 - t) * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draw solid obstacles & the back layer of passable archways using user's illustrated sprite sheets */
function drawObstacleBack(ctx: CanvasRenderingContext2D, obs: Obstacle, time: number): void {
  if (!obs.active) return;
  if (obs.x + obs.w < -80 || obs.x > WORLD.WIDTH + 80) return;

  const sprites = getCachedSprites();
  const x = Math.round(obs.x);
  const y = Math.round(obs.y);
  const gy = WORLD.GROUND_Y;

  if (obs.kind === 'archway_passable') {
    const sheet = sprites?.sheet_archway_tower_bridge;
    if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;
    const c = MAP_CROPS.archway;
    ctx.fillStyle = 'rgba(20, 18, 28, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x + obs.w * 0.5, gy + 2, obs.w * 0.36, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sheet, c.sx, c.sy, c.sw, c.sh, x, y, obs.w, obs.h);
    return;
  }

  if (obs.kind === 'watchtower_solid') {
    const sheet = sprites?.sheet_archway_tower_bridge;
    if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;
    const c = MAP_CROPS.tower;
    ctx.fillStyle = 'rgba(20, 18, 28, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x + obs.w * 0.5, gy + 2, obs.w * 0.42, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sheet, c.sx, c.sy, c.sw, c.sh, x, y, obs.w, obs.h);
    return;
  }

  if (obs.kind === 'house_solid') {
    const sheet = sprites?.sheet_house;
    if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;
    const c = MAP_CROPS.house;
    ctx.fillStyle = 'rgba(20, 18, 28, 0.30)';
    ctx.beginPath();
    ctx.ellipse(x + obs.w * 0.5, gy + 2, obs.w * 0.44, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sheet, c.sx, c.sy, c.sw, c.sh, x, y, obs.w, obs.h);
    return;
  }

  if (obs.kind === 'brazier_low' || obs.kind === 'brazier_ground') {
    const sheet = sprites?.sheet_low_brazier_pedestal_brazier;
    if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;
    const c = MAP_CROPS.low_brazier;
    const splitFrac = 0.46;
    const bowlSrcY = c.sy + Math.round(c.sh * splitFrac);
    const bowlSrcH = c.sh - Math.round(c.sh * splitFrac);
    const bowlDstY = y + Math.round(obs.h * splitFrac);
    const bowlDstH = obs.h - Math.round(obs.h * splitFrac);
    ctx.fillStyle = 'rgba(20, 18, 28, 0.30)';
    ctx.beginPath();
    ctx.ellipse(x + obs.w * 0.5, gy + 1, obs.w * 0.38, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Draw animated flame behind/anchored cleanly at rim unless quenched by Diamond Aura
    if (!obs.flameExtinguished) {
      drawAnimatedBrazierFlame(ctx, sheet, c, x, y, obs.w, obs.h, splitFrac, time, obs.animPhase, 38);
    } else {
      const puff = ctx.createRadialGradient(x + obs.w * 0.5, bowlDstY - 2, 2, x + obs.w * 0.5, bowlDstY - 2, 24);
      puff.addColorStop(0, 'rgba(192, 132, 252, 0.36)');
      puff.addColorStop(1, 'rgba(126, 34, 206, 0)');
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.arc(x + obs.w * 0.5, bowlDstY - 2, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    // Always draw solid stone bowl in front so flame emerges from inside the brazier
    ctx.drawImage(sheet, c.sx, bowlSrcY, c.sw, bowlSrcH, x, bowlDstY, obs.w, bowlDstH);
    return;
  }

  if (obs.kind === 'brazier_pedestal' || obs.kind === 'brazier_parapet') {
    const sheet = sprites?.sheet_low_brazier_pedestal_brazier;
    if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;
    const c = MAP_CROPS.pedestal_brazier;
    const splitFrac = 0.235;
    const baseSrcY = c.sy + Math.round(c.sh * splitFrac);
    const baseSrcH = c.sh - Math.round(c.sh * splitFrac);
    const baseDstY = y + Math.round(obs.h * splitFrac);
    const baseDstH = obs.h - Math.round(obs.h * splitFrac);
    ctx.fillStyle = 'rgba(20, 18, 28, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x + obs.w * 0.5, gy + 2, obs.w * 0.42, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!obs.flameExtinguished) {
      drawAnimatedBrazierFlame(ctx, sheet, c, x, y, obs.w, obs.h, splitFrac, time, obs.animPhase, 44);
    } else {
      const puff = ctx.createRadialGradient(x + obs.w * 0.5, baseDstY - 4, 2, x + obs.w * 0.5, baseDstY - 4, 26);
      puff.addColorStop(0, 'rgba(192, 132, 252, 0.38)');
      puff.addColorStop(1, 'rgba(126, 34, 206, 0)');
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.arc(x + obs.w * 0.5, baseDstY - 4, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(sheet, c.sx, baseSrcY, c.sw, baseSrcH, x, baseDstY, obs.w, baseDstH);
  }
}

/**
 * Draw ONLY the archway's overhead lintel + tiled roof IN FRONT of the runner
 * when the runner is BELOW the roof line. When standing or flying above the roof,
 * skip front occlusion so boots sit cleanly ON TOP of the walkable slate tiles!
 */
function drawArchwayFrontRoof(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  player: PlayerState,
): void {
  if (!obs.active || obs.kind !== 'archway_passable') return;
  if (obs.x + obs.w < -80 || obs.x > WORLD.WIDTH + 80) return;

  const roofY = WORLD.GROUND_Y + MAP_CROPS.archway.rooftopWalkOffsetY;
  // If runner is at or above the rooftop ridge, draw runner in front of the roof!
  if (player.y <= roofY + 12) return;

  const sprites = getCachedSprites();
  const sheet = sprites?.sheet_archway_tower_bridge;
  if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;

  const c = MAP_CROPS.archway;
  const openH = c.openingClearanceH;
  const lintelSrcH = Math.max(20, c.sh - Math.round(openH / c.scale));
  const lintelDrawH = Math.round(lintelSrcH * c.scale);
  ctx.drawImage(
    sheet,
    c.sx,
    c.sy,
    c.sw,
    lintelSrcH,
    Math.round(obs.x),
    Math.round(obs.y),
    obs.w,
    lintelDrawH,
  );
}

/**
 * Alarming neon violet pre-fire vibration/charge telegraph (~0.72s).
 * Features a jittering angled violet laser sightline + intensifying neon orb & tightening reticle!
 */
function drawArrowWarnings(ctx: CanvasRenderingContext2D, warnings: ArrowWarning[], time: number): void {
  for (let i = 0; i < warnings.length; i++) {
    const w = warnings[i];
    if (!w.active) continue;
    const progress = 1 - Math.max(0, w.timer / w.duration); // 0 -> 1
    const pulse = 0.55 + Math.sin(time * (36 + progress * 46) + w.volleyId * 1.7) * 0.45;
    const jitterY = Math.sin(time * 105 + w.volleyId * 3.1) * (1.2 + progress * 4.2);
    const intensity = 0.42 + progress * 0.58;
    const alpha = Math.min(1, intensity * (0.68 + pulse * 0.32));
    const rightX = WORLD.WIDTH;
    const wy = w.y + jitterY;

    ctx.save();
    ctx.translate(rightX - 4, wy);
    ctx.rotate(w.angle);

    // Full-width vibrant neon violet laser preview sightline
    const lineLen = WORLD.WIDTH + 80;
    const lineGrad = ctx.createLinearGradient(-lineLen, 0, 0, 0);
    lineGrad.addColorStop(0, `rgba(170, 68, 255, ${alpha * 0.14})`);
    lineGrad.addColorStop(0.55, `rgba(196, 86, 255, ${alpha * 0.42})`);
    lineGrad.addColorStop(1, `rgba(246, 214, 255, ${alpha * 0.90})`);

    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.6 + progress * 2.6;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = time * 160;
    ctx.beginPath();
    ctx.moveTo(-lineLen, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Vibrant neon violet charging orb halo on right horizon
    const glowR = 32 + progress * 26 + pulse * 12;
    const flashGrad = ctx.createRadialGradient(-4, 0, 2, -4, 0, glowR);
    flashGrad.addColorStop(0, `rgba(255, 248, 255, ${alpha})`);
    flashGrad.addColorStop(0.30, `rgba(218, 106, 255, ${alpha * 0.92})`);
    flashGrad.addColorStop(0.62, `rgba(138, 36, 255, ${alpha * 0.56})`);
    flashGrad.addColorStop(1, 'rgba(116, 20, 240, 0)');
    ctx.fillStyle = flashGrad;
    ctx.beginPath();
    ctx.arc(-4, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Tightening neon lilac diamond reticle
    const diamondS = 15 - progress * 5 + pulse * 2.8;
    ctx.strokeStyle = `rgba(248, 224, 255, ${alpha})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6 - diamondS, 0);
    ctx.lineTo(-6, -diamondS * 0.65);
    ctx.lineTo(-6 + diamondS * 0.55, 0);
    ctx.lineTo(-6, diamondS * 0.65);
    ctx.closePath();
    ctx.stroke();

    // Crisp leading chevron arrow
    ctx.fillStyle = `rgba(255, 244, 255, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(-28 - progress * 8, 0);
    ctx.lineTo(-10, -6);
    ctx.lineTo(-13, 0);
    ctx.lineTo(-10, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

/** High-luminance vibrant neon violet magic beams with pulsing electric jitter */
function drawArrowRays(ctx: CanvasRenderingContext2D, arrows: ArrowRay[], time: number): void {
  for (let i = 0; i < arrows.length; i++) {
    const ray = arrows[i];
    if (!ray.active) continue;
    const len = ray.length;
    const pulse = 0.86 + Math.sin(time * 42 + ray.phase) * 0.14;
    const jitter = Math.sin(time * 95 + ray.phase * 2.3) * 1.6;

    ctx.save();
    ctx.translate(ray.x, ray.y);
    ctx.rotate(ray.angle);

    // Wide electric neon violet outer bloom
    const bloomGrad = ctx.createLinearGradient(0, 0, len + 34, 0);
    bloomGrad.addColorStop(0, `rgba(196, 86, 255, ${0.95 * pulse})`);
    bloomGrad.addColorStop(0.22, `rgba(154, 48, 255, ${0.78 * pulse})`);
    bloomGrad.addColorStop(0.62, `rgba(116, 22, 245, ${0.42 * pulse})`);
    bloomGrad.addColorStop(1, 'rgba(92, 12, 220, 0)');
    ctx.fillStyle = bloomGrad;
    ctx.fillRect(-10, -13, len + 44, 26);

    // Pulsing neon magenta-violet mid-aura
    const midGrad = ctx.createLinearGradient(0, 0, len + 12, 0);
    midGrad.addColorStop(0, `rgba(240, 178, 255, ${0.9 * pulse})`);
    midGrad.addColorStop(0.35, `rgba(208, 92, 255, ${0.65 * pulse})`);
    midGrad.addColorStop(1, 'rgba(152, 42, 255, 0)');
    ctx.fillStyle = midGrad;
    ctx.fillRect(-6, -6.2, len + 18, 12.4);

    // Subtle energy crackle jitter filament along shaft
    ctx.strokeStyle = `rgba(244, 200, 255, ${0.75 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.22, -jitter * 1.8);
    ctx.lineTo(len * 0.45, jitter * 1.9);
    ctx.lineTo(len * 0.72, -jitter * 1.4);
    ctx.lineTo(len * 0.94, jitter * 0.9);
    ctx.stroke();

    // Incandescent white-lilac razor core
    const coreGrad = ctx.createLinearGradient(0, 0, len, 0);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.28, '#f5d4ff');
    coreGrad.addColorStop(0.74, '#cf66ff');
    coreGrad.addColorStop(1, 'rgba(176, 62, 255, 0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(-4, -2.8, len + 4, 5.6);

    // Razor diamond neon spearhead tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(10, -6.2);
    ctx.lineTo(5, 0);
    ctx.lineTo(10, 6.2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

function drawFlowers(ctx: CanvasRenderingContext2D, flowers: Flower[], time: number): void {
  const sprites = getCachedSprites();
  const sheet = sprites?.flowers;
  if (!sheet || !sheet.complete || sheet.naturalWidth === 0) return;

  for (let i = 0; i < flowers.length; i++) {
    const f = flowers[i];
    if (!f.active || f.x < -70 || f.x > WORLD.WIDTH + 70) continue;

    const bob = Math.sin(time * 3.4 + f.bobPhase) * 5;
    const fx = f.x;
    const fy = f.y + bob;
    const size = f.type === 'gold' ? 60 : f.type === 'violet' ? 46 : 40;
    const glowColor =
      f.type === 'gold'
        ? 'rgba(255, 214, 90, 0.48)'
        : f.type === 'violet'
          ? 'rgba(176, 128, 255, 0.34)'
          : 'rgba(110, 218, 255, 0.28)';

    const grad = ctx.createRadialGradient(fx, fy, 4, fx, fy, size * 0.88);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fx, fy, size * 0.88, 0, Math.PI * 2);
    ctx.fill();

    const crop = SPRITE_CROPS.flowers[f.type];
    const dw = size * (crop.sw / crop.sh);
    drawCrop(ctx, sheet, crop, fx - dw / 2, fy - size / 2, dw, size);
  }
}

/** Collectible Diamond Aura Portal — neon violet (#C084FC / #7E22CE) rim, contained halo, translucent center */
function drawAuraPortals(
  ctx: CanvasRenderingContext2D,
  portals: AuraPortal[],
  time: number,
): void {
  for (let i = 0; i < portals.length; i++) {
    const p = portals[i];
    if (!p.active || p.x < -90 || p.x > WORLD.WIDTH + 90) continue;

    const bob = Math.sin(time * 4.0 + p.phase) * 6;
    const pulse = 0.9 + Math.sin(time * 5.8 + p.phase) * 0.1;
    const px = p.x;
    const py = p.y + bob;
    const r = p.radius * pulse;

    ctx.save();
    ctx.translate(px, py);

    // Contained neon violet ambient halo (no white cream blowout)
    const halo = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.48);
    halo.addColorStop(0, 'rgba(192, 132, 252, 0.22)');
    halo.addColorStop(0.55, 'rgba(126, 34, 206, 0.26)');
    halo.addColorStop(1, 'rgba(126, 34, 206, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // Outer neon violet diamond portal rim with translucent center
    ctx.save();
    ctx.rotate(Math.sin(time * 1.8 + p.phase) * 0.12);
    const rx = r * 0.92;
    const ry = r * 1.18;

    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.lineTo(rx, 0);
    ctx.lineTo(0, ry);
    ctx.lineTo(-rx, 0);
    ctx.closePath();

    const fillGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, ry);
    fillGrad.addColorStop(0, 'rgba(126, 34, 206, 0.06)');
    fillGrad.addColorStop(0.68, 'rgba(126, 34, 206, 0.22)');
    fillGrad.addColorStop(1, 'rgba(192, 132, 252, 0.36)');
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Deep violet outer bevel border (#7E22CE) + crisp neon edge (#C084FC)
    ctx.strokeStyle = '#7E22CE';
    ctx.lineWidth = 5.2;
    ctx.stroke();
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inner counter-facet neon ring keeping center crystal-clear and translucent
    const irx = rx * 0.60;
    const iry = ry * 0.60;
    ctx.beginPath();
    ctx.moveTo(0, -iry);
    ctx.lineTo(irx, 0);
    ctx.lineTo(0, iry);
    ctx.lineTo(-irx, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(192, 132, 252, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Delicate violet star core glint (subtle, non-whiteout)
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -iry * 0.45);
    ctx.lineTo(0, iry * 0.45);
    ctx.moveTo(-irx * 0.45, 0);
    ctx.lineTo(irx * 0.45, 0);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  runner: RunnerId,
  player: PlayerState,
  obstacles: Obstacle[],
  time: number,
): void {
  const sprites = getCachedSprites();
  if (!sprites) return;

  const runSheet = runner === 'pampi' ? sprites.pampiRun : sprites.jonsiRun;
  const airSheet = runner === 'pampi' ? sprites.pampiAir : sprites.jonsiAir;
  const crops = SPRITE_CROPS[runner];

  // Dynamic contact shadow: anchor cleanly on archway, house, or watchtower roof when above it
  let shadowSurfaceY: number = WORLD.GROUND_Y;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (!obs.active) continue;
    let roofY: number | null = null;
    let inset = 0;
    if (obs.kind === 'archway_passable') {
      roofY = WORLD.GROUND_Y + MAP_CROPS.archway.rooftopWalkOffsetY;
      inset = MAP_CROPS.archway.rooftopInsetX;
    } else if (obs.kind === 'house_solid') {
      roofY = WORLD.GROUND_Y + MAP_CROPS.house.rooftopWalkOffsetY;
      inset = MAP_CROPS.house.rooftopInsetX;
    } else if (obs.kind === 'watchtower_solid') {
      roofY = WORLD.GROUND_Y + MAP_CROPS.tower.rooftopWalkOffsetY;
      inset = MAP_CROPS.tower.rooftopInsetX;
    }
    if (
      roofY !== null &&
      player.x >= obs.x + inset &&
      player.x <= obs.x + obs.w - inset &&
      player.y <= roofY + 18 &&
      roofY < shadowSurfaceY
    ) {
      shadowSurfaceY = roofY;
    }
  }

  const heightAboveSurface = Math.max(0, shadowSurfaceY - player.y);
  const shadowScale = Math.max(0.32, 1 - heightAboveSurface / 310);
  if (player.y <= shadowSurfaceY + 24) {
    ctx.save();
    ctx.fillStyle = `rgba(18, 22, 34, ${0.34 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(player.x, shadowSurfaceY + 2, 26 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  if (player.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
    ctx.globalAlpha = 0.62;
  }

  const drawH = 88;
  ctx.translate(player.x, player.y);

  if (player.animState === 'run') {
    const stridePhase = player.runCycle * Math.PI * 2;
    const poseIdx = Math.floor(player.runCycle * 2) % 2;
    const crop = poseIdx === 0 ? crops.run0 : crops.run1;
    const dw = drawH * (crop.sw / crop.sh);

    // Subtle kinetic vertical bounce & micro stride squash/stretch on real full-body sprites
    const bobY = -Math.abs(Math.sin(stridePhase)) * 3.4;
    const stridePulse = Math.cos(stridePhase * 2);
    const sx = player.scaleX * (1 + stridePulse * 0.025);
    const sy = player.scaleY * (1 - stridePulse * 0.025);

    ctx.translate(0, bobY);
    ctx.rotate(player.tilt);
    ctx.scale(sx, sy);

    // Render 100% authentic attached Pampi/Jonsi artwork including real trousers & boots!
    if (runSheet && runSheet.complete && runSheet.naturalWidth > 0) {
      drawCrop(ctx, runSheet, crop, -dw * crop.anchorX, -drawH + 5, dw, drawH);
    }
  } else {
    const crop =
      player.animState === 'fly-up'
        ? crops.flyUp
        : player.animState === 'glide-down'
          ? crops.glideDown
          : crops.failBroken;
    const dw = drawH * (crop.sw / crop.sh);
    ctx.rotate(player.tilt);
    ctx.scale(player.scaleX, player.scaleY);
    if (airSheet && airSheet.complete && airSheet.naturalWidth > 0) {
      drawCrop(ctx, airSheet, crop, -dw * crop.anchorX, -drawH + 6, dw, drawH);
    }
  }

  ctx.restore();

  if (player.auraTimer > 0 && player.alive) {
    // Active 5-second neon violet Diamond Aura shield (#C084FC / #7E22CE) — contained halo, clear character center!
    const expiringSoon = player.auraTimer < 1.2;
    const blink = expiringSoon ? 0.45 + Math.abs(Math.sin(time * 20)) * 0.55 : 1.0;
    const pulse = 1 + Math.sin(time * 8.2) * 0.038;
    const cy = player.y - 44;
    const rx = 44 * pulse;
    const ry = 56 * pulse;

    ctx.save();
    ctx.translate(player.x, cy);
    ctx.globalAlpha = blink;

    // Contained neon violet halo outside diamond rim
    const outerHalo = ctx.createRadialGradient(0, 0, rx * 0.72, 0, 0, ry * 1.18);
    outerHalo.addColorStop(0, 'rgba(126, 34, 206, 0)');
    outerHalo.addColorStop(0.68, 'rgba(126, 34, 206, 0.22)');
    outerHalo.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(0, 0, ry * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Very translucent center glass so PAMPI / JONSI stay sharp and legible
    const auraGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, ry);
    auraGrad.addColorStop(0, 'rgba(126, 34, 206, 0.03)');
    auraGrad.addColorStop(0.72, 'rgba(126, 34, 206, 0.14)');
    auraGrad.addColorStop(1, 'rgba(192, 132, 252, 0.28)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.lineTo(rx, 0);
    ctx.lineTo(0, ry);
    ctx.lineTo(-rx, 0);
    ctx.closePath();
    ctx.fill();

    // Layered neon violet portal border (#7E22CE base + #C084FC neon edge)
    ctx.strokeStyle = '#7E22CE';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Subtle inner facet ring
    const irx = rx * 0.80;
    const iry = ry * 0.80;
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -iry);
    ctx.lineTo(irx, 0);
    ctx.lineTo(0, iry);
    ctx.lineTo(-irx, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  if (player.invulnTimer > 0 && player.alive) {
    ctx.save();
    const shieldAlpha = 0.35 + Math.sin(time * 22) * 0.2;
    ctx.strokeStyle = `rgba(255, 224, 125, ${shieldAlpha})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y - 44, 34, 46, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const t = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = p.alpha * t;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPopups(ctx: CanvasRenderingContext2D, popups: ScorePopup[]): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < popups.length; i++) {
    const pop = popups[i];
    if (!pop.active) continue;
    const t = Math.max(0, pop.life / pop.maxLife);
    ctx.globalAlpha = Math.min(1, t * 1.45);
    const fontSize = Math.round(18 * pop.scale);
    ctx.font = `800 ${fontSize}px "Exo 2", system-ui, sans-serif`;
    const label = pop.text.toUpperCase();
    ctx.strokeStyle = 'rgba(14, 18, 28, 0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(label, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(label, pop.x, pop.y);
  }
  ctx.restore();
}

export function renderGameFrame(ctx: CanvasRenderingContext2D, state: RenderSceneState): void {
  ctx.save();
  ctx.translate(state.shakeX, state.shakeY);

  // 1. Seamless golden mountain valley parallax sky
  drawParallaxBackground(ctx, state.scrollDist, state.time);

  // 2. Illustrated ground strips & flush wooden bridges
  for (let i = 0; i < state.segments.length; i++) {
    if (state.segments[i].active) drawGroundSegment(ctx, state.segments[i]);
  }

  // 3. Illustrated obstacles: archway (back pass), tower, low brazier, pedestal brazier
  for (let i = 0; i < state.obstacles.length; i++) {
    drawObstacleBack(ctx, state.obstacles[i], state.time);
  }

  // 4. Crystal lotus flowers & Diamond Aura Portals
  drawFlowers(ctx, state.flowers, state.time);
  drawAuraPortals(ctx, state.auraPortals, state.time);

  // 5. Runner (contact shadow locks to archway/house/tower roof when atop!)
  drawPlayer(ctx, state.runner, state.player, state.obstacles, state.time);

  // 6. Archway front roof/lintel pass (skipped when runner is atop or above roof!)
  for (let i = 0; i < state.obstacles.length; i++) {
    drawArchwayFrontRoof(ctx, state.obstacles[i], state.player);
  }

  // 7. Particles, angled high-luminance magic beams & vibrating charge telegraphs
  drawParticles(ctx, state.particles);
  drawArrowRays(ctx, state.arrows, state.time);
  drawArrowWarnings(ctx, state.warnings, state.time);

  // 8. Score popups
  drawPopups(ctx, state.popups);

  ctx.restore();

  if (state.hitFlash > 0.01) {
    ctx.fillStyle = `rgba(255, 240, 200, ${state.hitFlash * 0.42})`;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
  }

  if (state.crashVignette > 0.01) {
    const vGrad = ctx.createRadialGradient(
      WORLD.WIDTH * 0.5,
      WORLD.HEIGHT * 0.5,
      WORLD.WIDTH * 0.22,
      WORLD.WIDTH * 0.5,
      WORLD.HEIGHT * 0.5,
      WORLD.WIDTH * 0.72,
    );
    vGrad.addColorStop(0, 'rgba(180, 32, 24, 0)');
    vGrad.addColorStop(1, `rgba(120, 18, 18, ${state.crashVignette * 0.52})`);
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
  }
}
