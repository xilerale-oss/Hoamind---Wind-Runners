import {
  ASSET_PATHS,
  SHEET_SIZE,
  SPRITE_CROPS,
  type FlowerType,
  type RunnerId,
  type SpriteCrop,
} from '../game/types';

function CropImage({
  src,
  crop,
  alt,
  size,
  className = '',
}: {
  src: string;
  crop: SpriteCrop;
  alt: string;
  size: number;
  className?: string;
}) {
  const aspect = crop.sw / crop.sh;
  const boxW = aspect >= 1 ? size : size * aspect;
  const boxH = aspect >= 1 ? size / aspect : size;
  const scale = boxW / crop.sw;

  return (
    <div
      className={`relative overflow-hidden shrink-0 ${className}`}
      style={{ width: boxW, height: boxH }}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        draggable={false}
        style={{
          position: 'absolute',
          maxWidth: 'none',
          width: SHEET_SIZE.w * scale,
          height: SHEET_SIZE.h * scale,
          left: -crop.sx * scale,
          top: -crop.sy * scale,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}

export function RunnerPortrait({
  runner,
  pose = 'run',
  size = 56,
  className = '',
}: {
  runner: RunnerId;
  pose?: 'run' | 'fail';
  size?: number;
  className?: string;
}) {
  if (pose === 'fail') {
    const src = runner === 'pampi' ? ASSET_PATHS.pampiAir : ASSET_PATHS.jonsiAir;
    const crop = SPRITE_CROPS[runner].failBroken;
    return (
      <CropImage
        src={src}
        crop={crop}
        alt={`${runner} broken wing`}
        size={size}
        className={className}
      />
    );
  }
  const src = runner === 'pampi' ? ASSET_PATHS.pampiRun : ASSET_PATHS.jonsiRun;
  const crop = SPRITE_CROPS[runner].run0;
  return (
    <CropImage
      src={src}
      crop={crop}
      alt={runner === 'pampi' ? 'Pampi' : 'Jonsi'}
      size={size}
      className={className}
    />
  );
}

export function FlowerSpriteIcon({
  type,
  size = 28,
  className = '',
}: {
  type: FlowerType;
  size?: number;
  className?: string;
}) {
  const crop = SPRITE_CROPS.flowers[type];
  const label = type === 'gold' ? 'Gold lotus' : type === 'violet' ? 'Violet lotus' : 'Blue lotus';
  return (
    <CropImage
      src={ASSET_PATHS.flowers}
      crop={crop}
      alt={label}
      size={size}
      className={className}
    />
  );
}
