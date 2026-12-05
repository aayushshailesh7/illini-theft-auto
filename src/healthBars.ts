import type { PerspectiveCamera } from "three";
import { Vector3 } from "three";
import { createElement } from "./dom";

/** A health bar over someone in the world: where, in the scene, and how full, from 0 to 1. */
export interface WorldHealthBar {
  position: Vector3;
  share: number;
}

export interface HealthBars {
  /** As many bars as can show at once. */
  readonly most: number;
  /** Shows the first `count` of the bars over their people, and hides the rest. */
  show(bars: WorldHealthBar[], count: number, camera: PerspectiveCamera): void;
}

/**
 * Small health bars floating over people: only ever a handful, for whoever was just hit or
 * is under the crosshair, never one for everyone. The bars are made once and moved about.
 */
export function createHealthBars(layer: HTMLElement, most: number): HealthBars {
  const elements = Array.from({ length: most }, () => {
    const fill = createElement("span", { className: "health-bar-fill" });
    const bar = createElement("div", { className: "health-bar" }, [fill]);
    bar.hidden = true;
    layer.append(bar);
    return { bar, fill };
  });
  const projected = new Vector3();
  return {
    most,
    show(bars, count, camera) {
      const { clientWidth, clientHeight } = layer;
      elements.forEach(({ bar, fill }, index) => {
        const shown = index < count ? bars[index] : null;
        if (shown) {
          projected.copy(shown.position).project(camera);
        }
        // Past 1 the point is behind the camera.
        const isInView =
          shown !== null &&
          projected.z < 1 &&
          Math.abs(projected.x) < 1 &&
          Math.abs(projected.y) < 1;
        bar.hidden = !isInView;
        if (isInView && shown) {
          const x = Math.round((projected.x * 0.5 + 0.5) * clientWidth);
          const y = Math.round((-projected.y * 0.5 + 0.5) * clientHeight);
          bar.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
          fill.style.transform = `scaleX(${shown.share.toFixed(3)})`;
          bar.classList.toggle("is-low", shown.share < 0.35);
        }
      });
    },
  };
}
