import { describe, expect, it } from "vitest";
import {
  chooseRoof,
  isClearOnRoof,
  planFlatRoof,
  planPitchedRoof,
  type RoofLayout,
  type RoofSite,
} from "./roofPlan";

/** A 40 by 24 metre block with a 10 metre courtyard in the middle. */
const BLOCK: RoofSite = {
  rings: [
    [0, 0, 40, 0, 40, 24, 0, 24, 0, 0],
    [15, 7, 25, 7, 25, 17, 15, 17, 15, 7],
  ],
  level: 18,
  parapetTop: 18.7,
  kind: "apartments",
  style: "plain",
  seed: 42,
};

const LAYOUTS: RoofLayout[] = ["bare", "plant", "scattered", "solar", "garden", "lounge"];

describe("flat roofs", () => {
  it("puts everything on the roof itself, clear of the edges and the courtyard", () => {
    for (const layout of LAYOUTS) {
      for (let seed = 0; seed < 20; seed += 1) {
        const { props } = planFlatRoof({ ...BLOCK, seed }, layout);
        for (const prop of props.filter((each) => each.kind !== "light")) {
          expect(isClearOnRoof(BLOCK.rings, prop.east, prop.north, 0)).toBe(true);
          expect(prop.bottom).toBeGreaterThanOrEqual(BLOCK.level);
        }
      }
    }
  });

  it("is the same on every visit", () => {
    expect(planFlatRoof(BLOCK, "plant")).toEqual(planFlatRoof(BLOCK, "plant"));
  });

  it("varies from building to building", () => {
    const first = planFlatRoof({ ...BLOCK, seed: 1 }, "scattered").props;
    const second = planFlatRoof({ ...BLOCK, seed: 2 }, "scattered").props;
    expect(first).not.toEqual(second);
  });

  it("always has a way up and somewhere for the rain to go", () => {
    const kinds = planFlatRoof(BLOCK, "bare").props.map((prop) => prop.kind);
    expect(kinds.some((kind) => kind === "hatch" || kind === "bulkhead")).toBe(true);
    expect(kinds).toContain("drain");
  });

  it("lays out a plant deck of air-conditioning units, and rows of solar panels", () => {
    const plant = planFlatRoof(BLOCK, "plant").props;
    expect(plant.filter((prop) => prop.kind === "hvac").length).toBeGreaterThan(0);
    const solar = planFlatRoof(BLOCK, "solar").props;
    expect(solar.filter((prop) => prop.kind === "solar").length).toBeGreaterThan(10);
  });

  it("lights tall buildings for aircraft, and only tall ones", () => {
    const tall = planFlatRoof({ ...BLOCK, level: 45, parapetTop: 45.7 }, "bare").props;
    expect(tall.filter((prop) => prop.kind === "light").length).toBeGreaterThanOrEqual(4);
    const low = planFlatRoof(BLOCK, "bare").props;
    expect(low.some((prop) => prop.kind === "light")).toBe(false);
  });

  it("avoids a roof a close neighbour already has", () => {
    const first = chooseRoof(BLOCK, () => false);
    const second = chooseRoof(BLOCK, (look) => look === `${first.surface}|${first.layout}`);
    expect(`${second.surface}|${second.layout}`).not.toBe(`${first.surface}|${first.layout}`);
  });
});

describe("pitched roofs", () => {
  const hall = {
    outline: [0, 0, 30, 0, 30, 14, 0, 14, 0, 0],
    ridge: [6, 6, 24, 6, 24, 8, 6, 8, 6, 6],
    eave: 12,
    top: 17,
  };

  it("has a gutter along every eave and caps over the ridge and hips", () => {
    const { beams } = planPitchedRoof(hall, true, 3);
    expect(beams.filter((beam) => beam.kind === "gutter")).toHaveLength(4);
    expect(beams.filter((beam) => beam.kind === "hipCap")).toHaveLength(4);
    expect(beams.some((beam) => beam.kind === "ridgeCap")).toBe(true);
  });

  it("puts dormers along the long slopes of campus halls, on the roof", () => {
    const dormers = planPitchedRoof(hall, true, 3).props.filter((prop) => prop.kind === "dormer");
    expect(dormers.length).toBeGreaterThanOrEqual(4);
    for (const dormer of dormers) {
      expect(dormer.bottom).toBeGreaterThan(hall.eave - 1);
      expect(dormer.bottom).toBeLessThan(hall.top);
    }
  });
});
