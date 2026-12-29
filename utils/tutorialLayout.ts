/**
 * Pure geometry for the tutorial spotlight and card. No React, no native calls,
 * so every rule here is unit-tested in utils/__tests__/tutorialLayout.test.ts.
 *
 * All values are window coordinates in points.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** The rect grown by `pad` on every side, clipped to the screen. */
export function padRect(rect: Rect, pad: number, screen: Size): Rect {
  const left = clamp(rect.x - pad, 0, screen.width);
  const top = clamp(rect.y - pad, 0, screen.height);
  const right = clamp(rect.x + rect.width + pad, 0, screen.width);
  const bottom = clamp(rect.y + rect.height + pad, 0, screen.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * The rectangles that dim the screen around a hole: top, bottom, left and right.
 * A hole that touches an edge gets no rectangle on that side, so the result has
 * fewer than four entries and never contains an empty one.
 */
export function scrimRects(hole: Rect, screen: Size): Rect[] {
  const left = clamp(hole.x, 0, screen.width);
  const top = clamp(hole.y, 0, screen.height);
  const right = clamp(hole.x + hole.width, 0, screen.width);
  const bottom = clamp(hole.y + hole.height, 0, screen.height);

  const rects: Rect[] = [
    { x: 0, y: 0, width: screen.width, height: top },
    { x: 0, y: bottom, width: screen.width, height: screen.height - bottom },
    { x: 0, y: top, width: left, height: bottom - top },
    { x: right, y: top, width: screen.width - right, height: bottom - top },
  ];
  return rects.filter((rect) => rect.width > 0 && rect.height > 0);
}

/** Four short bars that make an L-shaped corner at each corner of `rect`. */
export function cornerBars(rect: Rect, length: number, thickness: number): Rect[] {
  const left = rect.x;
  const top = rect.y;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  return [
    { x: left, y: top, width: length, height: thickness },
    { x: left, y: top, width: thickness, height: length },
    { x: right - length, y: top, width: length, height: thickness },
    { x: right - thickness, y: top, width: thickness, height: length },
    { x: left, y: bottom - thickness, width: length, height: thickness },
    { x: left, y: bottom - length, width: thickness, height: length },
    { x: right - length, y: bottom - thickness, width: length, height: thickness },
    { x: right - thickness, y: bottom - length, width: thickness, height: length },
  ];
}

export interface CardPlacementOptions {
  /** Space kept between the card and the hole. */
  gap?: number;
  /** Space kept between the card and the screen edges, beyond the safe insets. */
  margin?: number;
}

/**
 * Where the card's top-left corner goes.
 *
 * With no hole the card is centred on the screen. With a hole the card goes
 * below it when there is room, otherwise above it, otherwise on whichever side
 * has more room. It is always centred horizontally and kept inside the safe
 * area, so it never covers its own highlight unless the screen is too small.
 */
export function placeCard(
  hole: Rect | null,
  card: Size,
  screen: Size,
  safe: Insets,
  options: CardPlacementOptions = {},
): { x: number; y: number } {
  const gap = options.gap ?? 16;
  const margin = options.margin ?? 20;
  const x = (screen.width - card.width) / 2;

  const topLimit = safe.top + margin;
  const bottomLimit = Math.max(topLimit, screen.height - safe.bottom - margin - card.height);

  if (!hole) {
    const centred =
      topLimit + (screen.height - safe.top - safe.bottom - 2 * margin - card.height) / 2;
    return { x, y: clamp(centred, topLimit, bottomLimit) };
  }

  const below = hole.y + hole.height + gap;
  const above = hole.y - gap - card.height;
  const roomBelow = screen.height - safe.bottom - margin - below;
  const roomAbove = hole.y - gap - (safe.top + margin);

  // If the card does not fit below, the side with more room wins. When the
  // card fits above but not below, roomAbove is the larger of the two, so this
  // also picks above without a separate check.
  let y: number;
  if (roomBelow >= card.height) {
    y = below;
  } else {
    y = roomBelow >= roomAbove ? below : above;
  }
  return { x, y: clamp(y, topLimit, bottomLimit) };
}
