import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createWorld, type WorldContents, type WorldInfo } from "./worldData";
import { createFlyover, FLYOVER_STOPS, LOOP_SECONDS } from "./worldFlyover";

/** The real map, from the files the game loads. */
function loadMap() {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(new URL(`../public/world/${name}.json`, import.meta.url), "utf8"));
  return createWorld(
    read("world") as WorldInfo,
    {
      buildings: read("buildings"),
      roads: read("roads"),
      areas: read("areas"),
      trees: read("trees"),
    } as WorldContents,
  );
}

describe("the menu's flight round campus", () => {
  it("never passes through a building, all the way round", () => {
    const world = loadMap();
    const flyover = createFlyover(FLYOVER_STOPS, (point, height) => {
      const { east, north } = world.toLocal(point);
      return new Vector3(east, height, -north);
    });
    const camera = new Vector3();
    const target = new Vector3();
    const tooLow: string[] = [];
    for (let second = 0; second < LOOP_SECONDS; second += 0.5) {
      flyover.poseAt(second, camera, target);
      const below = world.buildingHeightAt(world.toLngLat({ east: camera.x, north: -camera.z }));
      // Clear of the roof by a few metres, so a parapet or crown does not fill the view.
      if (camera.y < below + 5) {
        tooLow.push(`${second}s: ${camera.y.toFixed(0)} m over a ${below.toFixed(0)} m building`);
      }
    }
    expect(tooLow).toEqual([]);
  });
});
