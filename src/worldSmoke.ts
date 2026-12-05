import { CanvasTexture, Color, Group, Sprite, SpriteMaterial, Vector3 } from "three";
import { steadyRandom } from "./worldTrees";

const PUFFS = 40;
const PUFF_LIFE_SECONDS = 1.8;
/** Puffs a second: a few from a damaged car, many from a wreck. */
const FEWEST_PUFFS_PER_SECOND = 4;
const MOST_PUFFS_PER_SECOND = 18;
const RISE_METERS_PER_SECOND = 1.3;
const LIGHT_SMOKE = new Color("#b9b9b9");
const DARK_SMOKE = new Color("#262626");

export interface Smoke {
  scenery: Group;
  /**
   * Moves the smoke on for one frame. `from` is where it pours out, or null for none, and
   * `amount` how bad it is, from 0 (a wisp of grey) to 1 (thick black smoke).
   */
  update(seconds: number, from: Vector3 | null, amount: number): void;
}

/** A soft round blot, white in the middle and clear at the edge, for each puff. */
function puffTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    const glow = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    glow.addColorStop(0.5, "rgba(255, 255, 255, 0.35)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/**
 * Smoke pouring from under the bonnet of a damaged car: puffs that rise, spread and fade,
 * grey at first and black once the car is wrecked.
 */
export function createSmoke(): Smoke {
  const scenery = new Group();
  const texture = puffTexture();
  const puffs = Array.from({ length: PUFFS }, () => {
    const sprite = new Sprite(
      new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    sprite.visible = false;
    scenery.add(sprite);
    return { sprite, age: Infinity, drift: new Vector3() };
  });
  let next = 0;
  let owed = 0;
  let draws = 0;

  return {
    scenery,
    update(seconds, from, amount) {
      if (from && amount > 0) {
        owed +=
          seconds *
          (FEWEST_PUFFS_PER_SECOND + (MOST_PUFFS_PER_SECOND - FEWEST_PUFFS_PER_SECOND) * amount);
        while (owed >= 1) {
          owed -= 1;
          const puff = puffs[next];
          next = (next + 1) % PUFFS;
          puff.age = 0;
          puff.sprite.position.copy(from);
          draws += 2;
          puff.drift.set(steadyRandom(draws, 1) - 0.5, 0, steadyRandom(draws, 2) - 0.5);
          puff.sprite.material.color.copy(LIGHT_SMOKE).lerp(DARK_SMOKE, amount);
        }
      }
      for (const puff of puffs) {
        puff.age += seconds;
        const life = puff.age / PUFF_LIFE_SECONDS;
        puff.sprite.visible = life < 1;
        if (life >= 1) {
          continue;
        }
        puff.sprite.position.addScaledVector(puff.drift, seconds);
        puff.sprite.position.y += RISE_METERS_PER_SECOND * seconds;
        puff.sprite.scale.setScalar(0.5 + life * 2.2);
        puff.sprite.material.opacity = 0.75 * (1 - life);
      }
    },
  };
}
