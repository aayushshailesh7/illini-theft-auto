import { describe, expect, it } from "vitest";
import { addPanel, emptyMeshData, showPictureOnPanel } from "./meshData";
import type { Building, Road } from "./worldData";
import {
  addGableRoof,
  addPitchedRoof,
  createMainStreetFinder,
  createNearestStreet,
  facadeStyleOf,
  insetRing,
} from "./worldFacades";

const square = [0, 0, 20, 0, 20, 20, 0, 20, 0, 0];

describe("building details", () => {
  it("dresses campus buildings as Georgian and tall others as modern towers", () => {
    const building = (kind: Building["kind"], height: number): Building => ({
      kind,
      height,
      rings: [square],
    });
    expect(facadeStyleOf(building("campus", 15))).toBe("georgian");
    expect(facadeStyleOf(building("apartments", 70))).toBe("tower");
    expect(facadeStyleOf(building("apartments", 12))).toBe("plain");
  });

  it("moves an outline inward evenly, whichever way round it goes", () => {
    expect(insetRing(square, 2)).toEqual([2, 2, 18, 2, 18, 18, 2, 18, 2, 2]);
    const clockwise = [0, 0, 0, 20, 20, 20, 20, 0, 0, 0];
    expect(insetRing(clockwise, 2)).toEqual([2, 2, 2, 18, 18, 18, 18, 2, 2, 2]);
  });

  it("refuses an inset that would fold a narrow wing over itself", () => {
    const narrow = [0, 0, 40, 0, 40, 3, 0, 3, 0, 0];
    expect(insetRing(narrow, 2)).toBeNull();
  });

  it("gives a plain campus building a pitched roof, but not one with a courtyard", () => {
    const roof = emptyMeshData();
    const chimneys = emptyMeshData();
    const hall: Building = {
      kind: "campus",
      height: 14,
      rings: [[0, 0, 60, 0, 60, 25, 0, 25, 0, 0]],
    };
    expect(addPitchedRoof(roof, chimneys, hall)).toMatchObject({ eave: 14 });
    expect(Math.max(...roof.positions.filter((_, index) => index % 3 === 1))).toBeGreaterThan(14);
    expect(chimneys.positions.length).toBeGreaterThan(0);
    const withCourtyard: Building = {
      ...hall,
      rings: [hall.rings[0], [20, 8, 40, 8, 40, 16, 20, 16, 20, 8]],
    };
    expect(addPitchedRoof(emptyMeshData(), emptyMeshData(), withCourtyard)).toBeNull();
  });

  it("finds walls that face a main street, for shopfronts", () => {
    // A main street running east along north = 30.
    const roads: Road[] = [
      { kind: "major", width: 12, isOneWay: false, points: [-50, 30, 80, 30] },
    ];
    const facesMainStreet = createMainStreetFinder(roads);
    // The north wall of a building just south of the street faces it; the south wall does not.
    expect(facesMainStreet([20, 20], [0, 20], [0, 1])).toBe(true);
    expect(facesMainStreet([0, 0], [20, 0], [0, -1])).toBe(false);
  });

  it("shows a sign the right way round, whichever way its wall was walked", () => {
    // A wall facing south, seen from the south: its west end is on the viewer's left.
    const area = { left: 0.25, right: 0.5, bottom: 0.5, top: 0.75 };
    for (const [from, to] of [
      [
        [0, 0],
        [10, 0],
      ],
      [
        [10, 0],
        [0, 0],
      ],
    ] as [number, number][][]) {
      const panel = emptyMeshData();
      addPanel(panel, from as [number, number], to as [number, number], 3, 4, [0, -1]);
      const along = [to[0] - from[0], to[1] - from[1]].map((value) => value / 10);
      showPictureOnPanel(panel, area, along, [0, -1]);
      // The first corner is at `from`; the west end is the one at east = 0.
      const westCornerU = from[0] === 0 ? panel.uvs[0] : panel.uvs[2];
      expect(westCornerU).toBe(area.left);
    }
  });
});

describe("more building variety", () => {
  it("dresses campus buildings on the engineering campus as modern ones", () => {
    const hall: Building = { kind: "campus", height: 15, rings: [square] };
    expect(facadeStyleOf(hall, 100)).toBe("georgian");
    expect(facadeStyleOf(hall, 700)).toBe("modern");
  });

  it("puts a gable roof on a rectangle, but not on an L-shaped outline", () => {
    const rectangle: Building = {
      kind: "other",
      height: 9,
      rings: [[0, 0, 20, 0, 20, 10, 0, 10, 0, 0]],
    };
    const roof = emptyMeshData();
    const gables = emptyMeshData();
    expect(addGableRoof(roof, gables, rectangle)).toBe(true);
    const heights = roof.positions.filter((_, index) => index % 3 === 1);
    // The ridge runs along the long side, about four metres up for a ten-metre-wide building.
    expect(Math.max(...heights)).toBeCloseTo(9 + 10 * 0.38, 5);
    expect(gables.positions.length).toBeGreaterThan(0);
    const ell: Building = {
      kind: "other",
      height: 9,
      rings: [[0, 0, 10, 0, 10, 5, 5, 5, 5, 10, 0, 10, 0, 0]],
    };
    expect(addGableRoof(emptyMeshData(), emptyMeshData(), ell)).toBe(false);
  });

  it("finds the nearest street to a building, within reach", () => {
    const roads: Road[] = [{ kind: "street", width: 8, isOneWay: false, points: [0, 30, 100, 30] }];
    const nearestStreet = createNearestStreet(roads);
    const nearest = nearestStreet(50, 10);
    expect(nearest?.[1]).toBe(30);
    expect(Math.abs((nearest?.[0] ?? 0) - 50)).toBeLessThan(4);
    expect(nearestStreet(50, 500)).toBeNull();
  });
});
