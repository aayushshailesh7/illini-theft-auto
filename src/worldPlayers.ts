import {
  BoxGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { createElement } from "./dom";
import type { NetPose } from "./netSync";
import { createHelicopterModel, placeHelicopter, type HelicopterModel } from "./worldHeli";
import { carGeometries } from "./worldTraffic";

/** Name tags are shown up to this far away. */
const TAG_SEEN_WITHIN_METERS = 350;
/** A stride swings the legs this far, walking and running, in radians, this many times a metre. */
const STRIDE_SWING = { walk: 0.5, run: 0.9 };
const STRIDES_PER_METER = 0.9;
const SKIN = "#c68c5d";
const TROUSERS = "#2a3140";

/** Another player in the game, and where they are now. */
export interface OtherPlayer {
  id: string;
  name: string;
  color: string;
  pose: NetPose;
  /** Their connection dropped, and their place is being kept for them. */
  isAway: boolean;
  /** Their health as the server has it, from 0 to 100, and when they were last hit (ms). */
  health: number;
  hurtAt: number;
}

interface Shown {
  group: Group;
  walker: Group;
  legs: [Group, Group];
  arms: [Group, Group];
  car: Group;
  helicopter: HelicopterModel;
  tag: HTMLElement;
  stride: number;
  tagText: string;
}

export interface OtherPlayers {
  scenery: Group;
  /**
   * Draws the other players for a frame: on foot, in a car or in a helicopter, each in their
   * own colour, with their name floating over them.
   */
  update(players: OtherPlayer[], camera: PerspectiveCamera, seconds: number): void;
}

/** A limb that swings from its top: a box hanging down from a pivot. */
function limb(width: number, length: number, color: string): Group {
  const pivot = new Group();
  const mesh = new Mesh(
    new BoxGeometry(width, length, width).translate(0, -length / 2, 0),
    new MeshStandardMaterial({ color, roughness: 0.8 }),
  );
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

/**
 * Other players online: walkers whose legs and arms swing as they go (and who lie down when
 * knocked out), cars, and helicopters, in each player's colour, with name tags in `tags`.
 * `toScene` turns a map position and a height into the scene's coordinates.
 */
export function createOtherPlayers(
  toScene: (point: { lng: number; lat: number }, height: number) => Vector3,
  tags: HTMLElement,
): OtherPlayers {
  const scenery = new Group();
  const shown = new Map<string, Shown>();
  const head = new Vector3();
  const carShape = carGeometries();

  /** A player has gone: what was made just for them is handed back. The car shape is shared. */
  function remove(gone: Shown): void {
    scenery.remove(gone.group);
    gone.tag.remove();
    gone.group.traverse((part) => {
      if (part instanceof Mesh) {
        if (part.geometry !== carShape.body && part.geometry !== carShape.darkParts) {
          part.geometry.dispose();
        }
        (part.material as Material).dispose();
      }
    });
  }

  function build(player: OtherPlayer): Shown {
    const group = new Group();
    // On foot: legs, a jacket in the player's colour, arms and a head, 1.75 m tall.
    const walker = new Group();
    const legs: [Group, Group] = [limb(0.17, 0.85, TROUSERS), limb(0.17, 0.85, TROUSERS)];
    legs[0].position.set(-0.11, 0.88, 0);
    legs[1].position.set(0.11, 0.88, 0);
    const body = new Mesh(
      new BoxGeometry(0.46, 0.62, 0.26).translate(0, 1.18, 0),
      new MeshStandardMaterial({ color: player.color, roughness: 0.7 }),
    );
    body.castShadow = true;
    const arms: [Group, Group] = [limb(0.12, 0.6, player.color), limb(0.12, 0.6, player.color)];
    arms[0].position.set(-0.3, 1.46, 0);
    arms[1].position.set(0.3, 1.46, 0);
    const headMesh = new Mesh(
      new SphereGeometry(0.13, 12, 10).translate(0, 1.62, 0),
      new MeshStandardMaterial({ color: SKIN, roughness: 0.6 }),
    );
    walker.add(...legs, body, ...arms, headMesh);
    // In a car: an ordinary car in their colour.
    const car = new Group();
    const carBody = new Mesh(
      carShape.body,
      new MeshStandardMaterial({ color: player.color, metalness: 0.5, roughness: 0.35 }),
    );
    const carDark = new Mesh(
      carShape.darkParts,
      new MeshStandardMaterial({ color: "#15191d", metalness: 0.6, roughness: 0.3 }),
    );
    carBody.castShadow = true;
    car.add(carBody, carDark);
    const helicopter = createHelicopterModel("player", player.color);
    group.add(walker, car, helicopter.group);
    scenery.add(group);
    const tag = createElement("div", { className: "player-tag", text: player.name });
    tag.style.setProperty("--player-color", player.color);
    tags.append(tag);
    return { group, walker, legs, arms, car, helicopter, tag, stride: 0, tagText: player.name };
  }

  return {
    scenery,
    update(players, camera, seconds) {
      const present = new Set(players.map((player) => player.id));
      for (const [id, gone] of shown) {
        if (!present.has(id)) {
          remove(gone);
          shown.delete(id);
        }
      }
      for (const player of players) {
        const view = shown.get(player.id) ?? build(player);
        shown.set(player.id, view);
        const { pose } = player;
        const isShown = pose.mode !== "watching";
        view.group.visible = isShown;
        view.walker.visible = pose.mode === "walking";
        view.car.visible = pose.mode === "driving";
        view.helicopter.group.visible = pose.mode === "flying";
        if (!isShown) {
          view.tag.hidden = true;
          continue;
        }
        // A helicopter's height, or a walker's on a roof or falling; a car is on the ground.
        const spot = toScene(pose, pose.mode === "driving" ? 0 : pose.altitude);
        const radians = (-pose.heading * Math.PI) / 180;
        if (pose.mode === "flying") {
          view.group.position.set(0, 0, 0);
          view.group.rotation.set(0, 0, 0);
          placeHelicopter(
            view.helicopter.group,
            spot.x,
            spot.y,
            spot.z,
            pose.heading,
            pose.pitch,
            pose.roll,
          );
          view.helicopter.spinRotors(pose.rotor, seconds);
        } else {
          view.group.position.copy(spot);
          view.group.rotation.set(0, radians, 0);
        }
        if (pose.mode === "walking") {
          // Legs and arms swing with each stride; a punch throws the right arm forward; a
          // player knocked out lies on the ground.
          view.stride += Math.abs(pose.speed) * seconds * STRIDES_PER_METER * Math.PI;
          const swing =
            pose.action === "run"
              ? STRIDE_SWING.run
              : pose.action === "walk"
                ? STRIDE_SWING.walk
                : 0;
          const angle = Math.sin(view.stride) * swing;
          view.legs[0].rotation.x = angle;
          view.legs[1].rotation.x = -angle;
          view.arms[0].rotation.x = -angle;
          view.arms[1].rotation.x = pose.action === "punch" ? Math.PI / 2 : angle;
          view.walker.rotation.x = pose.action === "down" ? -Math.PI / 2 : 0;
          view.walker.position.y = pose.action === "down" ? 0.15 : 0;
        }
        // The name tag, over their head, while they are near enough and in front of the camera.
        head.copy(spot);
        head.y += pose.mode === "flying" ? 3.6 : pose.mode === "driving" ? 2.2 : 2.1;
        const distance = head.distanceTo(camera.position);
        head.project(camera);
        const isInView = head.z < 1 && Math.abs(head.x) < 1.1 && Math.abs(head.y) < 1.1;
        view.tag.hidden = !isInView || distance > TAG_SEEN_WITHIN_METERS;
        const tagText = player.isAway ? `${player.name} (reconnecting…)` : player.name;
        if (tagText !== view.tagText) {
          view.tagText = tagText;
          view.tag.textContent = tagText;
        }
        if (!view.tag.hidden) {
          const x = ((head.x + 1) / 2) * tags.clientWidth;
          const y = ((1 - head.y) / 2) * tags.clientHeight;
          view.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        }
      }
    },
  };
}
