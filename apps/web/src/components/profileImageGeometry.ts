export interface ImageOffset { x: number; y: number }

export function normalizeQuarterTurn(rotation: number): 0 | 90 | 180 | 270 {
  const normalized = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  return normalized as 0 | 90 | 180 | 270;
}

export function rotatedImageSize(width: number, height: number, rotation: number) {
  const turn = normalizeQuarterTurn(rotation);
  return turn === 90 || turn === 270
    ? { width: height, height: width }
    : { width, height };
}

export function coverScale(imageWidth: number, imageHeight: number, viewportWidth: number, viewportHeight: number, rotation: number): number {
  const rotated = rotatedImageSize(imageWidth, imageHeight, rotation);
  if (rotated.width <= 0 || rotated.height <= 0 || viewportWidth <= 0 || viewportHeight <= 0) return 1;
  return Math.max(viewportWidth / rotated.width, viewportHeight / rotated.height);
}

export function clampImageOffset(offset: ImageOffset, imageWidth: number, imageHeight: number, viewportWidth: number, viewportHeight: number, rotation: number, zoom: number): ImageOffset {
  const rotated = rotatedImageSize(imageWidth, imageHeight, rotation);
  const scale = coverScale(imageWidth, imageHeight, viewportWidth, viewportHeight, rotation) * Math.max(1, zoom);
  const maxX = Math.max(0, (rotated.width * scale - viewportWidth) / 2);
  const maxY = Math.max(0, (rotated.height * scale - viewportHeight) / 2);
  const clamp = (value: number, maximum: number) => maximum === 0 ? 0 : Math.max(-maximum, Math.min(maximum, Number.isFinite(value) ? value : 0));
  return {
    x: clamp(offset.x, maxX),
    y: clamp(offset.y, maxY),
  };
}

export function imageOutputSize(width: number, aspectRatio: number) {
  const safeWidth = Math.max(1, Math.round(width));
  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  return { width: safeWidth, height: Math.max(1, Math.round(safeWidth / safeAspect)) };
}
