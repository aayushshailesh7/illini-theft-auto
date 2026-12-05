import { createElement } from "./dom";
import { MOST_RPM, REDLINE_RPM } from "./gearbox";

/** The dials' size on screen, in page pixels. */
const DIAL_PIXELS = 200;
/** A dial sweeps three quarters of a circle, from bottom left round to bottom right. */
const SWEEP_START = (135 * Math.PI) / 180;
const SWEEP = (270 * Math.PI) / 180;
const TOP_MPH = 120;
/** The needles move like a real gauge's: springy but quickly settled, never jumping. */
const NEEDLE_STIFFNESS = 120;
const NEEDLE_DAMPING = 2 * Math.sqrt(NEEDLE_STIFFNESS);

interface DialDesign {
  /** The largest value on the dial. */
  most: number;
  /** A numbered tick every so much, and a small tick every so much. */
  major: number;
  minor: number;
  /** What the numbers show for a value, such as 3 for 3000 rpm. */
  label(value: number): string;
  /** Where the red zone starts, if the dial has one. */
  redFrom?: number;
  glow: string;
  caption: string;
}

const SPEEDOMETER: DialDesign = {
  most: TOP_MPH,
  major: 20,
  minor: 5,
  label: (value) => String(value),
  glow: "#2fd4ff",
  caption: "MPH",
};

const TACHOMETER: DialDesign = {
  most: MOST_RPM,
  major: 1000,
  minor: 250,
  label: (value) => String(value / 1000),
  redFrom: REDLINE_RPM,
  glow: "#ff9a4a",
  caption: "×1000 RPM",
};

function angleOf(value: number, most: number): number {
  return SWEEP_START + SWEEP * Math.min(1, Math.max(0, value / most));
}

/**
 * Draws the parts of a dial that never move: a bevelled metal ring, a dark face shaded from
 * the middle, small and large ticks, the numbers with a soft glow, and the red zone.
 */
function drawDialFace(context: CanvasRenderingContext2D, design: DialDesign, size: number): void {
  const middle = size / 2;
  const radius = size / 2 - 2;
  // The ring: light metal at the top left, dark at the bottom right, then the reverse
  // just inside it, which reads as a bevel.
  const ring = context.createLinearGradient(0, 0, size, size);
  ring.addColorStop(0, "#f4f6f8");
  ring.addColorStop(0.45, "#8d939b");
  ring.addColorStop(1, "#2a2d33");
  context.fillStyle = ring;
  context.beginPath();
  context.arc(middle, middle, radius, 0, Math.PI * 2);
  context.fill();
  const bevel = context.createLinearGradient(size, size, 0, 0);
  bevel.addColorStop(0, "#e6e9ec");
  bevel.addColorStop(0.5, "#6c727a");
  bevel.addColorStop(1, "#1d2025");
  context.fillStyle = bevel;
  context.beginPath();
  context.arc(middle, middle, radius * 0.94, 0, Math.PI * 2);
  context.fill();
  const face = context.createRadialGradient(
    middle,
    middle * 0.85,
    radius * 0.1,
    middle,
    middle,
    radius * 0.9,
  );
  face.addColorStop(0, "#22262f");
  face.addColorStop(1, "#06070b");
  context.fillStyle = face;
  context.beginPath();
  context.arc(middle, middle, radius * 0.9, 0, Math.PI * 2);
  context.fill();

  const faceRadius = radius * 0.9;
  if (design.redFrom !== undefined) {
    context.strokeStyle = "rgba(255, 40, 50, 0.85)";
    context.lineWidth = faceRadius * 0.09;
    context.beginPath();
    context.arc(
      middle,
      middle,
      faceRadius * 0.86,
      angleOf(design.redFrom, design.most),
      angleOf(design.most, design.most),
    );
    context.stroke();
  }
  for (let value = 0; value <= design.most + 0.001; value += design.minor) {
    const isMajor = Math.abs(value / design.major - Math.round(value / design.major)) < 0.001;
    const angle = angleOf(value, design.most);
    const outer = faceRadius * 0.93;
    const inner = faceRadius * (isMajor ? 0.78 : 0.86);
    context.strokeStyle = isMajor ? "#f2f4f8" : "rgba(242, 244, 248, 0.55)";
    context.lineWidth = isMajor ? 3 : 1.5;
    context.beginPath();
    context.moveTo(middle + Math.cos(angle) * inner, middle + Math.sin(angle) * inner);
    context.lineTo(middle + Math.cos(angle) * outer, middle + Math.sin(angle) * outer);
    context.stroke();
    if (isMajor) {
      const reach = faceRadius * 0.63;
      const isRed = design.redFrom !== undefined && value >= design.redFrom - 0.001;
      context.save();
      context.shadowColor = isRed ? "#ff3040" : design.glow;
      context.shadowBlur = 8;
      context.fillStyle = isRed ? "#ff6b6b" : "#ffffff";
      context.font = `400 ${Math.round(size * 0.1)}px "Bebas Neue", Impact, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(
        design.label(value),
        middle + Math.cos(angle) * reach,
        middle + Math.sin(angle) * reach,
      );
      context.restore();
    }
  }
  context.fillStyle = "rgba(169, 177, 194, 0.85)";
  context.font = `600 ${Math.round(size * 0.055)}px Rajdhani, sans-serif`;
  context.textAlign = "center";
  context.fillText(design.caption, middle, middle + faceRadius * 0.7);
}

/** A tapered needle with a short tail, and the cap over its pivot. */
function drawNeedle(context: CanvasRenderingContext2D, angle: number, size: number): void {
  const middle = size / 2;
  const length = size * 0.36;
  context.save();
  context.translate(middle, middle);
  context.rotate(angle);
  context.shadowColor = "rgba(255, 70, 40, 0.9)";
  context.shadowBlur = 8;
  const needle = context.createLinearGradient(0, -3, 0, 3);
  needle.addColorStop(0, "#ff8a5c");
  needle.addColorStop(1, "#d92a14");
  context.fillStyle = needle;
  context.beginPath();
  context.moveTo(-size * 0.07, -size * 0.016);
  context.lineTo(length, -size * 0.004);
  context.lineTo(length, size * 0.004);
  context.lineTo(-size * 0.07, size * 0.016);
  context.closePath();
  context.fill();
  context.restore();
  const cap = context.createRadialGradient(middle - 3, middle - 3, 1, middle, middle, size * 0.06);
  cap.addColorStop(0, "#d9dde2");
  cap.addColorStop(1, "#2b2f36");
  context.fillStyle = cap;
  context.beginPath();
  context.arc(middle, middle, size * 0.055, 0, Math.PI * 2);
  context.fill();
}

/** One dial: its face drawn once, then the needle and readout drawn over it each frame. */
function createDial(design: DialDesign): {
  canvas: HTMLCanvasElement;
  draw(value: number, seconds: number, readout: string, readoutGlow: string): void;
  redrawFace(): void;
} {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.round(DIAL_PIXELS * scale);
  const canvas = createElement("canvas", { className: "gauge" });
  canvas.width = size;
  canvas.height = size;
  canvas.style.width = `${DIAL_PIXELS}px`;
  canvas.style.height = `${DIAL_PIXELS}px`;
  const face = document.createElement("canvas");
  face.width = size;
  face.height = size;
  const context = canvas.getContext("2d");
  const faceContext = face.getContext("2d");
  let angle = angleOf(0, design.most);
  let angleSpeed = 0;
  const redrawFace = (): void => {
    if (faceContext) {
      faceContext.clearRect(0, 0, size, size);
      drawDialFace(faceContext, design, size);
    }
  };
  redrawFace();
  return {
    canvas,
    redrawFace,
    draw(value, seconds, readout, readoutGlow) {
      // A damped spring pulls the needle towards the value.
      const target = angleOf(value, design.most);
      const step = Math.min(seconds, 0.05);
      angleSpeed += (NEEDLE_STIFFNESS * (target - angle) - NEEDLE_DAMPING * angleSpeed) * step;
      angle += angleSpeed * step;
      if (!context) {
        return;
      }
      context.clearRect(0, 0, size, size);
      context.drawImage(face, 0, 0);
      context.save();
      context.shadowColor = readoutGlow;
      context.shadowBlur = 10;
      context.fillStyle = "#ffffff";
      context.font = `400 ${Math.round(size * 0.17)}px "Bebas Neue", Impact, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(readout, size / 2, size * 0.69);
      context.restore();
      drawNeedle(context, angle, size);
    },
  };
}

export interface GaugeCluster {
  /** Moves the needles towards a speed (mph) and revs, and shows the gear, for one frame. */
  update(mph: number, rpm: number, gear: string, seconds: number): void;
}

/** A speedometer and a rev counter side by side, like a car's dashboard. */
export function createGaugeCluster(container: HTMLElement): GaugeCluster {
  const tachometer = createDial(TACHOMETER);
  const speedometer = createDial(SPEEDOMETER);
  container.replaceChildren(tachometer.canvas, speedometer.canvas);
  // The faces' numbers use the game's font, which may still be arriving.
  void document.fonts?.ready.then(() => {
    tachometer.redrawFace();
    speedometer.redrawFace();
  });
  return {
    update(mph, rpm, gear, seconds) {
      tachometer.draw(rpm, seconds, gear, rpm >= REDLINE_RPM ? "#ff3040" : "#ff9a4a");
      speedometer.draw(mph, seconds, String(Math.round(mph)), "#2fd4ff");
    },
  };
}

const AIRSPEED: DialDesign = {
  most: 100,
  major: 10,
  minor: 2,
  label: (value) => String(value),
  glow: "#2fd4ff",
  caption: "KNOTS",
};

const ALTIMETER: DialDesign = {
  most: 1000,
  major: 100,
  minor: 20,
  label: (value) => String(value / 100),
  glow: "#7dff9a",
  caption: "FEET ×100",
};

/**
 * A compass card that turns with the helicopter, under a fixed mark at the top showing the
 * heading, with the heading in degrees as a readout, framed like the other dials.
 */
function createCompass(): { canvas: HTMLCanvasElement; draw(heading: number): void } {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.round(DIAL_PIXELS * scale);
  const canvas = createElement("canvas", { className: "gauge" });
  canvas.width = size;
  canvas.height = size;
  canvas.style.width = `${DIAL_PIXELS}px`;
  canvas.style.height = `${DIAL_PIXELS}px`;
  const face = document.createElement("canvas");
  face.width = size;
  face.height = size;
  const faceContext = face.getContext("2d");
  if (faceContext) {
    // The bezel and dark face of a dial with no marks, which the card is drawn over.
    drawDialFace(
      faceContext,
      { most: 1, major: 2, minor: 2, label: () => "", glow: "#ffffff", caption: "" },
      size,
    );
  }
  const context = canvas.getContext("2d");
  return {
    canvas,
    draw(heading) {
      if (!context) {
        return;
      }
      const middle = size / 2;
      const radius = size * 0.4;
      context.clearRect(0, 0, size, size);
      context.drawImage(face, 0, 0);
      context.save();
      context.translate(middle, middle);
      context.rotate((-heading * Math.PI) / 180);
      for (let degrees = 0; degrees < 360; degrees += 10) {
        const isMajor = degrees % 30 === 0;
        context.save();
        context.rotate((degrees * Math.PI) / 180);
        context.strokeStyle = isMajor ? "#f2f4f8" : "rgba(242, 244, 248, 0.55)";
        context.lineWidth = isMajor ? 3 : 1.5;
        context.beginPath();
        context.moveTo(0, -radius);
        context.lineTo(0, -radius * (isMajor ? 0.86 : 0.92));
        context.stroke();
        if (isMajor) {
          const letter = { 0: "N", 90: "E", 180: "S", 270: "W" }[degrees] ?? String(degrees / 10);
          context.fillStyle = degrees === 0 ? "#ff6b4a" : "#ffffff";
          context.shadowColor = degrees === 0 ? "#ff3040" : "#2fd4ff";
          context.shadowBlur = 8;
          context.font = `400 ${Math.round(size * (letter.length === 1 ? 0.11 : 0.08))}px "Bebas Neue", Impact, sans-serif`;
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(letter, 0, -radius * 0.7);
        }
        context.restore();
      }
      context.restore();
      // The fixed mark at the top, and a little helicopter in the middle.
      context.fillStyle = "#ff9a4a";
      context.beginPath();
      context.moveTo(middle, size * 0.06);
      context.lineTo(middle - size * 0.03, size * 0.12);
      context.lineTo(middle + size * 0.03, size * 0.12);
      context.closePath();
      context.fill();
      context.save();
      context.shadowColor = "#ffffff";
      context.shadowBlur = 10;
      context.fillStyle = "#ffffff";
      context.font = `400 ${Math.round(size * 0.15)}px "Bebas Neue", Impact, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(
        String(Math.round(heading) % 360).padStart(3, "0"),
        middle,
        middle + size * 0.02,
      );
      context.restore();
    },
  };
}

export interface FlightInstruments {
  /** Moves the needles to an airspeed (knots) and height (feet), and turns the compass. */
  update(knots: number, feet: number, heading: number, seconds: number): void;
}

/** An airspeed indicator, an altimeter and a compass, side by side, for flying. */
export function createFlightInstruments(container: HTMLElement): FlightInstruments {
  const airspeed = createDial(AIRSPEED);
  const altimeter = createDial(ALTIMETER);
  const compass = createCompass();
  container.replaceChildren(airspeed.canvas, altimeter.canvas, compass.canvas);
  void document.fonts?.ready.then(() => {
    airspeed.redrawFace();
    altimeter.redrawFace();
  });
  return {
    update(knots, feet, heading, seconds) {
      airspeed.draw(knots, seconds, String(Math.round(knots)), "#2fd4ff");
      altimeter.draw(feet, seconds, String(Math.round(feet)), "#7dff9a");
      compass.draw((heading + 360) % 360);
    },
  };
}
