import { describe, expect, it } from "vitest";
import {
  isAtExit,
  isBlockedInside,
  planInterior,
  shopInteriorKind,
  type Interior,
  type InteriorKind,
} from "./interiors";

const KINDS: InteriorKind[] = [
  "academic",
  "library",
  "union",
  "engineering",
  "theater",
  "dorm",
  "cafe",
  "pizza",
  "bar",
  "convenience",
  "bookstore",
  "phones",
];
const BODY_RADIUS = 0.3;
const STEP = 0.5;

/** Every spot, half a metre apart, that can be walked to from where the player comes in. */
function walkable(interior: Interior): { x: number; z: number }[] {
  const seen = new Set<string>();
  const reached: { x: number; z: number }[] = [];
  const queue = [{ x: 0, z: 1.5 }];
  while (queue.length > 0 && reached.length < 20000) {
    const spot = queue.shift() as { x: number; z: number };
    const key = `${Math.round(spot.x / STEP)},${Math.round(spot.z / STEP)}`;
    if (seen.has(key) || isBlockedInside(interior, spot.x, spot.z, BODY_RADIUS)) {
      continue;
    }
    seen.add(key);
    reached.push(spot);
    for (const [x, z] of [
      [STEP, 0],
      [-STEP, 0],
      [0, STEP],
      [0, -STEP],
    ]) {
      queue.push({ x: spot.x + x, z: spot.z + z });
    }
  }
  return reached;
}

describe("the insides of buildings", () => {
  for (const kind of KINDS) {
    it(`lays out a ${kind} with walls, furniture, lights and people, and no way out but the door`, () => {
      const interior = planInterior(kind, "Somewhere", 7);
      expect(interior.walls.length).toBeGreaterThan(3);
      expect(interior.props.length).toBeGreaterThan(5);
      expect(interior.lights.length).toBeGreaterThan(0);
      expect(interior.occupants.length).toBeGreaterThan(0);
      expect(interior.props.some((item) => item.kind === "door" && Math.abs(item.x) < 0.1)).toBe(
        true,
      );
      expect(isBlockedInside(interior, interior.start.x, interior.start.z, BODY_RADIUS)).toBe(
        false,
      );
      expect(isAtExit(interior.start.x, interior.start.z)).toBe(true);
      // Everywhere the player can walk is inside a room: the walls have no gaps to outside.
      const spots = walkable(interior);
      expect(spots.length).toBeGreaterThan(40);
      const isInsideARoom = (spot: { x: number; z: number }): boolean =>
        interior.rooms.some(
          ({ box }) =>
            Math.abs(spot.x - box.x) <= box.width / 2 && Math.abs(spot.z - box.z) <= box.depth / 2,
        );
      expect(spots.filter((spot) => !isInsideARoom(spot))).toEqual([]);
    });
  }

  it("gives the same building the same rooms, and other buildings of its kind different ones", () => {
    const first = planInterior("academic", "Hall", 3);
    expect(planInterior("academic", "Hall", 3)).toEqual(first);
    expect(planInterior("academic", "Hall", 4)).not.toEqual(first);
  });

  it("knows what kind of shop a name belongs to", () => {
    expect(shopInteriorKind("Brew Haven Coffee", 0)).toBe("cafe");
    expect(shopInteriorKind("Quad Slice Pizza", 0)).toBe("pizza");
    expect(shopInteriorKind("Prairie Books", 0)).toBe("bookstore");
    expect(shopInteriorKind("Ion Phones", 0)).toBe("phones");
    expect(shopInteriorKind("Mosaic Market", 0)).toBe("convenience");
  });
});
