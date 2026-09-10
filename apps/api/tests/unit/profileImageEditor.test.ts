import { clampImageOffset, coverScale, imageOutputSize, normalizeQuarterTurn, rotatedImageSize } from "../../../web/src/components/profileImageGeometry";

describe("profile image editor geometry", () => {
  it("normalizes left and right rotations to quarter turns", () => {
    expect(normalizeQuarterTurn(-90)).toBe(270);
    expect(normalizeQuarterTurn(450)).toBe(90);
    expect(rotatedImageSize(1200, 800, 90)).toEqual({ width: 800, height: 1200 });
  });

  it("covers square and card viewports without leaving an empty edge", () => {
    expect(coverScale(1200, 800, 400, 400, 0)).toBe(0.5);
    expect(coverScale(1200, 800, 400, 250, 90)).toBe(0.5);
  });

  it("clamps dragging to the visible image bounds and repairs invalid offsets", () => {
    expect(clampImageOffset({ x: 999, y: -999 }, 1200, 800, 400, 400, 0, 1)).toEqual({ x: 100, y: 0 });
    expect(clampImageOffset({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, 800, 800, 400, 400, 0, 1)).toEqual({ x: 0, y: 0 });
  });

  it("creates bounded output dimensions and falls back from an invalid aspect ratio", () => {
    expect(imageOutputSize(1200, 1.586)).toEqual({ width: 1200, height: 757 });
    expect(imageOutputSize(0, Number.NaN)).toEqual({ width: 1, height: 1 });
  });
});
