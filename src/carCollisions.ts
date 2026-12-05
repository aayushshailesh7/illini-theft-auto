/**
 * Cars running into cars. Every vehicle is a box on the ground, turned to its heading. This
 * file says whether two boxes overlap and which way to push them apart, how far ahead of a
 * car the next thing in its lane is, and how two vehicles' speeds change when they hit: by
 * their speeds and their weights, as momentum is shared out in a real crash.
 *
 * Positions are in metres east and north of the map's origin, headings in degrees clockwise
 * from north, and speeds in metres a second.
 */

/** A vehicle's outline on the ground. */
export interface CarBox {
  east: number;
  north: number;
  heading: number;
  /** From its middle to its nose, and from its middle to its side. */
  halfLength: number;
  halfWidth: number;
}

/** How big and heavy each kind of vehicle is. Weights are in cars: a bus is nine of them. */
export const VEHICLE_SIZES = {
  car: { halfLength: 2.2, halfWidth: 0.9, mass: 1 },
  bus: { halfLength: 6, halfWidth: 1.28, mass: 9 },
} as const;

/** How much of the speed two vehicles meet at is given back as a bounce: cars crumple. */
const BOUNCE = 0.25;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** How far a box reaches either side of its middle along a direction (a unit vector). */
function reachAlong(box: CarBox, axisEast: number, axisNorth: number): number {
  const radians = toRadians(box.heading);
  const [aheadEast, aheadNorth] = [Math.sin(radians), Math.cos(radians)];
  return (
    box.halfLength * Math.abs(aheadEast * axisEast + aheadNorth * axisNorth) +
    box.halfWidth * Math.abs(aheadNorth * axisEast - aheadEast * axisNorth)
  );
}

/**
 * How two boxes overlap: how deep, and the direction, as a unit [east, north], that moves
 * the first box out of the second by the shortest way. Null if they do not touch. Boxes that
 * overlap along every one of their own four directions overlap; the shallowest is the way out.
 */
export function boxOverlap(
  first: CarBox,
  second: CarBox,
): { depth: number; away: [number, number] } | null {
  const toFirstEast = first.east - second.east;
  const toFirstNorth = first.north - second.north;
  let depth = Infinity;
  let awayEast = 0;
  let awayNorth = 1;
  // Each box's own two directions: along it and across it.
  for (let axis = 0; axis < 4; axis += 1) {
    const radians = toRadians((axis < 2 ? first : second).heading);
    const axisEast = axis % 2 === 0 ? Math.sin(radians) : Math.cos(radians);
    const axisNorth = axis % 2 === 0 ? Math.cos(radians) : -Math.sin(radians);
    const apart = toFirstEast * axisEast + toFirstNorth * axisNorth;
    const overlap =
      reachAlong(first, axisEast, axisNorth) +
      reachAlong(second, axisEast, axisNorth) -
      Math.abs(apart);
    if (overlap <= 0) {
      return null;
    }
    if (overlap < depth) {
      depth = overlap;
      const side = apart >= 0 ? 1 : -1;
      awayEast = axisEast * side;
      awayNorth = axisNorth * side;
    }
  }
  return { depth, away: [awayEast, awayNorth] };
}

/** A box's four corners, as which end and which side each is at. */
const CORNER_ENDS = [1, 1, -1, -1];
const CORNER_SIDES = [1, -1, -1, 1];
/** Kept between calls, so looking ahead for every car every frame leaves no garbage. */
const cornerAhead = new Float64Array(4);
const cornerRight = new Float64Array(4);

/**
 * How far ahead of a car's nose the nearest part of another box is, within the strip of road
 * the car is about to drive over: as wide as `halfWidth` either side of its middle, and
 * `reach` long from its nose. Null if the box is not in that strip. Negative if the box is
 * already alongside the nose. This is what a driver looks at to brake in time.
 */
export function gapAhead(
  car: CarBox,
  other: CarBox,
  halfWidth: number,
  reach: number,
): number | null {
  const radians = toRadians(car.heading);
  const [aheadEast, aheadNorth] = [Math.sin(radians), Math.cos(radians)];
  const otherRadians = toRadians(other.heading);
  const [otherAheadEast, otherAheadNorth] = [Math.sin(otherRadians), Math.cos(otherRadians)];
  // The other box's corners, as how far ahead of the car's middle and how far to its right.
  let furthest = -Infinity;
  for (let corner = 0; corner < 4; corner += 1) {
    const along = other.halfLength * CORNER_ENDS[corner];
    const across = other.halfWidth * CORNER_SIDES[corner];
    const east = other.east + otherAheadEast * along + otherAheadNorth * across - car.east;
    const north = other.north + otherAheadNorth * along - otherAheadEast * across - car.north;
    cornerAhead[corner] = east * aheadEast + north * aheadNorth;
    cornerRight[corner] = east * aheadNorth - north * aheadEast;
    furthest = Math.max(furthest, cornerAhead[corner]);
  }
  // Something wholly behind the car's middle is being left behind, not driven into.
  if (furthest < 0) {
    return null;
  }
  // The nearest point of each side of the other box that lies inside the strip's width.
  let nearest = Infinity;
  for (let corner = 0; corner < 4; corner += 1) {
    const next = (corner + 1) % 4;
    const fromRight = cornerRight[corner];
    const toRight = cornerRight[next];
    // The part of this side, from 0 at one corner to 1 at the next, within the strip.
    let start = 0;
    let end = 1;
    if (fromRight === toRight) {
      if (Math.abs(fromRight) > halfWidth) {
        continue;
      }
    } else {
      const atLeft = (-halfWidth - fromRight) / (toRight - fromRight);
      const atRight = (halfWidth - fromRight) / (toRight - fromRight);
      start = Math.max(0, Math.min(atLeft, atRight));
      end = Math.min(1, Math.max(atLeft, atRight));
      if (start > end) {
        continue;
      }
    }
    const span = cornerAhead[next] - cornerAhead[corner];
    nearest = Math.min(
      nearest,
      cornerAhead[corner] + span * start,
      cornerAhead[corner] + span * end,
    );
  }
  // No side of the box comes inside the strip: it is off to one side.
  if (nearest === Infinity) {
    return null;
  }
  const gap = nearest - car.halfLength;
  return gap > reach ? null : gap;
}

/**
 * Two vehicles hit. Each has a velocity as [east, north] and a weight; `away` is the unit
 * direction from the second towards the first. Returns how much each one's velocity changes.
 * Nothing changes if they are already moving apart. Momentum is kept: the lighter one is
 * thrown the harder, and a bus barely notices a car.
 */
export function exchangeMomentum(
  firstVelocity: [number, number],
  firstMass: number,
  secondVelocity: [number, number],
  secondMass: number,
  away: [number, number],
): { first: [number, number]; second: [number, number]; closingSpeed: number } {
  // How fast the first is moving away from the second along the line between them.
  const parting =
    (firstVelocity[0] - secondVelocity[0]) * away[0] +
    (firstVelocity[1] - secondVelocity[1]) * away[1];
  if (parting >= 0) {
    return { first: [0, 0], second: [0, 0], closingSpeed: 0 };
  }
  const impulse = (-(1 + BOUNCE) * parting) / (1 / firstMass + 1 / secondMass);
  return {
    first: [(impulse / firstMass) * away[0], (impulse / firstMass) * away[1]],
    second: [(-impulse / secondMass) * away[0], (-impulse / secondMass) * away[1]],
    closingSpeed: -parting,
  };
}

/** A heading and a speed as a velocity, [east, north]. */
export function velocityOf(heading: number, speed: number): [number, number] {
  const radians = toRadians(heading);
  return [Math.sin(radians) * speed, Math.cos(radians) * speed];
}
