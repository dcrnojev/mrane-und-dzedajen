import type { Keyboard } from "#shared/input/keyboard";
import type { KartControls } from "./kart";
import type { TouchControls } from "./touch";

export interface MenuInput {
  back: boolean;
  confirm: boolean;
  /** -1 moves up the list, 1 down, 0 stays. */
  move: number;
}

export interface InputSnapshot {
  controls: KartControls;
  honkPressed: boolean;
  /** Gamepad menu navigation; the keyboard works the menu through normal focus instead. */
  menu: MenuInput;
  pausePressed: boolean;
}

export interface PlayerInput {
  /** Call once per frame, also while paused, so one-shot presses never carry over into the next race frame. */
  read(): InputSnapshot;
}

type PadButton = "back" | "confirm" | "drift" | "item" | "menuDown" | "menuUp" | "pause";

interface PadState {
  brake: number;
  buttons: Record<PadButton, boolean>;
  gas: number;
  steer: number;
}

// Button and axis numbers of the Gamepad API's "standard" layout.
const standard = {
  a: 0,
  b: 1,
  x: 2,
  leftShoulder: 4,
  rightShoulder: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  start: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
  leftStickX: 0,
  leftStickY: 1,
} as const;

const stickDeadZone = 0.18;
const menuStickThreshold = 0.6;
const driftKeys = ["ShiftLeft", "ShiftRight"];

/** Merges the keyboard, touch buttons and the first connected gamepad. */
export function createPlayerInput(keyboard: Keyboard, touch?: TouchControls): PlayerInput {
  let previousPad: PadState | null = null;

  return {
    read() {
      const pad = readGamepad();
      const buttons = touch?.read();
      const padPressed = (button: PadButton) => pad !== null && pad.buttons[button] && !(previousPad?.buttons[button] ?? false);
      const driftKeyPressed = driftKeys.filter((code) => keyboard.wasPressed(code)).length > 0;
      const steer = keyboard.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);
      const throttle = keyboard.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]);

      const snapshot: InputSnapshot = {
        controls: {
          drift: driftKeys.some((code) => keyboard.isDown(code)) || !!pad?.buttons.drift || !!buttons?.drift,
          steer: strongest(steer || buttons?.steer || 0, pad?.steer ?? 0),
          throttle: strongest(throttle, (pad?.gas ?? 0) - (pad?.brake ?? 0)) || buttons?.throttle || 0,
          trick: driftKeyPressed || padPressed("drift") || !!buttons?.trick,
          useItem: keyboard.wasPressed("Space") || padPressed("item") || !!buttons?.useItem,
        },
        honkPressed: keyboard.wasPressed("KeyH") || !!buttons?.honk,
        menu: {
          back: padPressed("back"),
          confirm: padPressed("confirm"),
          move: Number(padPressed("menuDown")) - Number(padPressed("menuUp")),
        },
        pausePressed: keyboard.wasPressed("Escape") || padPressed("pause") || !!buttons?.pause,
      };

      previousPad = pad;
      return snapshot;
    },
  };
}

function readGamepad(): PadState | null {
  // Browsers only offer the Gamepad API on secure pages (https or localhost).
  if (typeof navigator.getGamepads !== "function") return null;

  const pad = navigator.getGamepads().find((candidate) => candidate !== null && candidate.connected);

  if (!pad) return null;

  const pressed = (index: number) => pad.buttons[index]?.pressed ?? false;
  const value = (index: number) => pad.buttons[index]?.value ?? 0;
  const stickX = pad.axes[standard.leftStickX] ?? 0;
  const stickY = pad.axes[standard.leftStickY] ?? 0;

  return {
    brake: Math.max(value(standard.leftTrigger), Number(pressed(standard.b))),
    buttons: {
      back: pressed(standard.b),
      confirm: pressed(standard.a),
      drift: pressed(standard.leftShoulder) || pressed(standard.rightShoulder),
      item: pressed(standard.x),
      menuDown: pressed(standard.dpadDown) || stickY > menuStickThreshold,
      menuUp: pressed(standard.dpadUp) || stickY < -menuStickThreshold,
      pause: pressed(standard.start),
    },
    gas: Math.max(value(standard.rightTrigger), Number(pressed(standard.a))),
    steer: strongest(withDeadZone(stickX), Number(pressed(standard.dpadRight)) - Number(pressed(standard.dpadLeft))),
  };
}

function withDeadZone(axis: number): number {
  const magnitude = Math.abs(axis);
  return magnitude < stickDeadZone ? 0 : (Math.sign(axis) * (magnitude - stickDeadZone)) / (1 - stickDeadZone);
}

/** Whichever input is pushed further, so the keyboard and a gamepad never cancel each other out. */
function strongest(a: number, b: number): number {
  return Math.abs(a) >= Math.abs(b) ? a : b;
}
