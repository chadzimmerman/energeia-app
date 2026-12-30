import { cornerBars, padRect, placeCard, scrimRects } from "../tutorialLayout";

const screen = { width: 400, height: 800 };
const noInsets = { top: 0, bottom: 0, left: 0, right: 0 };

describe("padRect", () => {
  it("grows the rect on every side", () => {
    expect(padRect({ x: 100, y: 200, width: 50, height: 40 }, 8, screen)).toEqual({
      x: 92,
      y: 192,
      width: 66,
      height: 56,
    });
  });

  it("clamps to the screen when the rect sits on an edge", () => {
    expect(padRect({ x: 0, y: 0, width: 20, height: 20 }, 8, screen)).toEqual({
      x: 0,
      y: 0,
      width: 28,
      height: 28,
    });
    expect(padRect({ x: 380, y: 780, width: 20, height: 20 }, 8, screen)).toEqual({
      x: 372,
      y: 772,
      width: 28,
      height: 28,
    });
  });

  it("returns an empty rect when the input lies off screen", () => {
    const rect = padRect({ x: 900, y: 900, width: 10, height: 10 }, 4, screen);
    expect(rect.width).toBe(0);
    expect(rect.height).toBe(0);
  });
});

describe("scrimRects", () => {
  it("returns four rectangles around a hole in the middle", () => {
    const rects = scrimRects({ x: 100, y: 200, width: 50, height: 40 }, screen);
    expect(rects).toEqual([
      { x: 0, y: 0, width: 400, height: 200 },
      { x: 0, y: 240, width: 400, height: 560 },
      { x: 0, y: 200, width: 100, height: 40 },
      { x: 150, y: 200, width: 250, height: 40 },
    ]);
  });

  it("leaves out the side a hole touches the edge of", () => {
    const top = scrimRects({ x: 100, y: 0, width: 50, height: 40 }, screen);
    expect(top).toHaveLength(3);
    expect(top.find((rect) => rect.y === 0 && rect.width === 400)).toBeUndefined();

    const bottom = scrimRects({ x: 100, y: 760, width: 50, height: 40 }, screen);
    expect(bottom).toHaveLength(3);
  });

  it("drops a side at the left and right edges too", () => {
    expect(scrimRects({ x: 0, y: 300, width: 50, height: 40 }, screen)).toHaveLength(3);
    expect(scrimRects({ x: 350, y: 300, width: 50, height: 40 }, screen)).toHaveLength(3);
  });

  it("covers a hole in a corner with two rectangles", () => {
    const rects = scrimRects({ x: 0, y: 0, width: 50, height: 40 }, screen);
    expect(rects).toHaveLength(2);
  });

  it("covers the whole screen between the rectangles and the hole with no gaps", () => {
    const hole = { x: 120, y: 330, width: 60, height: 44 };
    const area = scrimRects(hole, screen).reduce((sum, rect) => sum + rect.width * rect.height, 0);
    expect(area).toBe(400 * 800 - hole.width * hole.height);
  });

  it("does not cover a hole that lies off screen with a negative size", () => {
    const rects = scrimRects({ x: 900, y: 900, width: 10, height: 10 }, screen);
    const area = rects.reduce((sum, rect) => sum + rect.width * rect.height, 0);
    expect(area).toBe(400 * 800);
  });
});

describe("cornerBars", () => {
  it("makes eight bars, two at each corner of the rect", () => {
    const bars = cornerBars({ x: 10, y: 20, width: 40, height: 30 }, 8, 2);
    expect(bars).toHaveLength(8);
    expect(bars[0]).toEqual({ x: 10, y: 20, width: 8, height: 2 });
    expect(bars[1]).toEqual({ x: 10, y: 20, width: 2, height: 8 });
    expect(bars[2]).toEqual({ x: 42, y: 20, width: 8, height: 2 });
    expect(bars[3]).toEqual({ x: 48, y: 20, width: 2, height: 8 });
    expect(bars[4]).toEqual({ x: 10, y: 48, width: 8, height: 2 });
    expect(bars[5]).toEqual({ x: 10, y: 42, width: 2, height: 8 });
    expect(bars[6]).toEqual({ x: 42, y: 48, width: 8, height: 2 });
    expect(bars[7]).toEqual({ x: 48, y: 42, width: 2, height: 8 });
  });
});

describe("placeCard", () => {
  const card = { width: 300, height: 200 };

  it("centres the card on the screen when there is no hole", () => {
    const { x, y } = placeCard(null, card, screen, noInsets);
    expect(x).toBe(50);
    expect(y).toBeCloseTo((800 - 200) / 2);
  });

  it("centres horizontally whatever the hole", () => {
    const { x } = placeCard({ x: 0, y: 100, width: 10, height: 10 }, card, screen, noInsets);
    expect(x).toBe(50);
  });

  it("puts the card below the hole when there is room", () => {
    const hole = { x: 100, y: 100, width: 50, height: 40 };
    const { y } = placeCard(hole, card, screen, noInsets);
    expect(y).toBe(100 + 40 + 16);
  });

  it("puts the card above the hole when there is no room below", () => {
    const hole = { x: 100, y: 600, width: 50, height: 40 };
    const { y } = placeCard(hole, card, screen, noInsets);
    expect(y).toBe(600 - 16 - 200);
  });

  it("uses the larger side when neither side fits", () => {
    const tall = { width: 300, height: 700 };
    // Below has 800 - 20 - 656 = 124 of room; above has 600 - 16 - 20 = 564.
    const low = { x: 100, y: 600, width: 50, height: 40 };
    expect(placeCard(low, tall, screen, noInsets).y).toBe(20);

    // Below has 800 - 20 - 356 = 424 of room; above has 300 - 16 - 20 = 264.
    const high = { x: 100, y: 300, width: 50, height: 40 };
    expect(placeCard(high, tall, screen, noInsets).y).toBe(80);
  });

  it("keeps the card inside the safe area", () => {
    const insets = { top: 59, bottom: 34, left: 0, right: 0 };
    const hole = { x: 100, y: 60, width: 50, height: 40 };
    const { y } = placeCard(hole, card, screen, insets);
    expect(y).toBe(60 + 40 + 16);

    const bottomHole = { x: 100, y: 700, width: 50, height: 40 };
    const bottom = placeCard(bottomHole, card, screen, insets);
    expect(bottom.y + card.height).toBeLessThanOrEqual(800 - 34 - 20);
  });

  it("clamps a card taller than the screen to the top margin", () => {
    const huge = { width: 300, height: 2000 };
    const { y } = placeCard(null, huge, screen, noInsets);
    expect(y).toBe(20);
  });

  it("honours custom gap and margin", () => {
    const hole = { x: 100, y: 100, width: 50, height: 40 };
    const { y } = placeCard(hole, card, screen, noInsets, { gap: 4, margin: 0 });
    expect(y).toBe(144);
  });

  it("centres exactly with top and bottom insets", () => {
    // Top limit 59 + 20 = 79. Centred: 79 + (800 - 59 - 34 - 40 - 200) / 2 = 312.5.
    const insets = { top: 59, bottom: 34, left: 0, right: 0 };
    expect(placeCard(null, card, screen, insets).y).toBe(312.5);
  });

  it("goes below a hole when the card fits exactly in the room below", () => {
    // Room below is 800 - 20 - 580 = 200, exactly the card height.
    const hole = { x: 100, y: 524, width: 50, height: 40 };
    expect(placeCard(hole, card, screen, noInsets).y).toBe(580);
  });

  it("measures the room below with the bottom inset and margin", () => {
    // Room below is 800 - 40 - 20 - 580 = 160, which is less than 200, so the card goes above.
    const insets = { top: 0, bottom: 40, left: 0, right: 0 };
    const hole = { x: 100, y: 524, width: 50, height: 40 };
    expect(placeCard(hole, card, screen, insets).y).toBe(524 - 16 - 200);
  });

  it("clamps a card below the hole to the bottom limit that respects the inset", () => {
    // Below the hole the card would start at 156. Bottom limit is 800 - 40 - 20 - 700 = 40.
    const tall = { width: 300, height: 700 };
    const insets = { top: 0, bottom: 40, left: 0, right: 0 };
    const hole = { x: 100, y: 100, width: 50, height: 40 };
    expect(placeCard(hole, tall, screen, insets).y).toBe(40);
  });

  it("picks the side with more room, comparing exact ties as below", () => {
    // Top inset 10 gives top limit 30. Room below and room above are both 339.
    const tall = { width: 300, height: 600 };
    const insets = { top: 10, bottom: 0, left: 0, right: 0 };
    const hole = { x: 100, y: 385, width: 50, height: 40 };
    // Below is 441, clamped to the bottom limit 800 - 20 - 600 = 180.
    expect(placeCard(hole, tall, screen, insets).y).toBe(180);
  });

  it("never covers the hole when the card fits on one side", () => {
    const hole = { x: 100, y: 300, width: 50, height: 40 };
    const { y } = placeCard(hole, card, screen, noInsets);
    const covers = y < hole.y + hole.height && y + card.height > hole.y;
    expect(covers).toBe(false);
  });
});
