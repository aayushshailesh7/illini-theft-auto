import { describe, expect, it } from "vitest";
import {
  canPoliceSee,
  hitOfficerWithCar,
  OFFICER_HEALTH,
  punchOfficer,
  startOfficer,
  startPoliceCar,
  startPoliceHeli,
  stepOfficer,
  stepPoliceCar,
  stepPoliceHeli,
  POLICE_HELI_ORBIT,
  type Officer,
  type PoliceCar,
  type IsBlocked,
  type Suspect,
} from "./police";

const OPEN: IsBlocked = () => false;
const onFoot = (east = 0, north = 0): Suspect => ({ east, north, isDriving: false, speed: 0 });

/** Steps an officer along, a sixtieth of a second at a time, and says if they arrested anyone. */
function chase(officer: Officer, seconds: number, suspect: Suspect | null, isBlocked = OPEN) {
  let arrested = false;
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    arrested ||= stepOfficer(officer, 1 / 60, suspect, isBlocked);
  }
  return arrested;
}

function drive(
  car: PoliceCar,
  seconds: number,
  suspect: Suspect | null,
  mayRam = false,
  isBlocked = OPEN,
) {
  let officersOut = 0;
  let rams = 0;
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    const result = stepPoliceCar(car, 1 / 60, suspect, mayRam, isBlocked);
    officersOut += result.officersOut;
    rams += Number(result.ram > 0);
  }
  return { officersOut, rams };
}

describe("officers on foot", () => {
  it("run the player down and arrest them once they have hold of them", () => {
    const officer = startOfficer(0, 30, 180);
    expect(chase(officer, 1, onFoot())).toBe(false);
    expect(chase(officer, 5, onFoot())).toBe(true);
  });

  it("cannot arrest someone driving away", () => {
    const officer = startOfficer(0, 2, 180);
    expect(chase(officer, 3, { east: 0, north: 0, isDriving: true, speed: 20 })).toBe(false);
  });

  it("go round a building in the way", () => {
    const officer = startOfficer(0, 20, 180);
    // A wall across the way, from 5 m to 15 m north and 3 m either side of the path.
    const wall = (east: number, north: number) => north > 5 && north < 15 && east > -3 && east < 6;
    chase(officer, 8, onFoot(), wall);
    expect(Math.hypot(officer.east, officer.north)).toBeLessThan(20);
  });

  it("find their way round a wide building to the player", () => {
    const officer = startOfficer(0, 30, 180);
    // A building 30 m wide and 10 m deep, right between the officer and the player.
    const building: IsBlocked = (east, north) => north > 10 && north < 20 && Math.abs(east) < 15;
    expect(chase(officer, 15, onFoot(), building)).toBe(true);
  });

  it("are knocked out by enough punches, and stay down", () => {
    const officer = startOfficer(0, 1, 180);
    for (let punch = 1; punch < OFFICER_HEALTH; punch += 1) {
      expect(punchOfficer(officer, 0, 0)).toBe("officerAssault");
    }
    expect(punchOfficer(officer, 0, 0)).toBe("officerKnockout");
    expect(chase(officer, 5, onFoot())).toBe(false);
    expect(officer.fallen).toBe(1);
  });

  it("are knocked out by a fast car, and only pushed aside by a slow one", () => {
    const struck = startOfficer(0, 2, 180);
    expect(hitOfficerWithCar(struck, 0, 15)).toBe("officerKnockout");
    chase(struck, 2, onFoot(0, -20));
    expect(struck.state).toBe("down");
    expect(struck.north).toBeGreaterThan(4);
    const nudged = startOfficer(0, 2, 180);
    expect(hitOfficerWithCar(nudged, 0, 2)).toBeNull();
    expect(nudged.state).toBe("chasing");
  });

  it("walk off once the player is no longer wanted", () => {
    const officer = startOfficer(0, 10, 180);
    chase(officer, 0.1, onFoot());
    chase(officer, 3, null);
    expect(officer.state).toBe("leaving");
    expect(officer.north).toBeGreaterThan(10);
  });
});

describe("police cars", () => {
  it("drive up to a player on foot, stop and let their officers out", () => {
    const car = startPoliceCar(0, 120, 180);
    const { officersOut } = drive(car, 15, onFoot());
    expect(officersOut).toBe(2);
    expect(car.state).toBe("stopped");
    expect(Math.hypot(car.east, car.north)).toBeLessThan(20);
  });

  it("ram a driving player only when allowed to", () => {
    const driving: Suspect = { east: 0, north: 0, isDriving: true, speed: 8 };
    expect(drive(startPoliceCar(0, 60, 180), 10, driving, false).rams).toBe(0);
    expect(drive(startPoliceCar(0, 60, 180), 10, driving, true).rams).toBeGreaterThan(0);
  });

  it("see the player from close by, and not from far away", () => {
    const officers = [startOfficer(0, 30, 180)];
    expect(canPoliceSee(officers, [], onFoot())).toBe(true);
    expect(canPoliceSee(officers, [], onFoot(0, -300))).toBe(false);
  });
});

describe("chasing a player in the air", () => {
  const flying: Suspect = { east: 0, north: 0, isDriving: true, speed: 0, altitude: 40 };

  it("cannot grab a player flying overhead, even standing right under them", () => {
    const officer = startOfficer(0.5, 0, 0);
    expect(chase(officer, 3, flying)).toBe(false);
  });

  it("sends a helicopter that flies in and circles over the player, seeing them", () => {
    const heli = startPoliceHeli(flying, 0);
    for (let frame = 0; frame < 60 * 30; frame += 1) {
      stepPoliceHeli(heli, 1 / 60, flying);
    }
    expect(heli.state).toBe("circling");
    expect(Math.hypot(heli.east, heli.north)).toBeCloseTo(POLICE_HELI_ORBIT.radius, 0);
    expect(heli.altitude).toBeGreaterThan(flying.altitude ?? 0);
    expect(canPoliceSee([], [], flying, [heli])).toBe(true);
  });

  it("flies off when the chase is over", () => {
    const heli = startPoliceHeli(flying, 0);
    heli.state = "circling";
    stepPoliceHeli(heli, 1, null);
    expect(heli.state).toBe("leaving");
  });
});
