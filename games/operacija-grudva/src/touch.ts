import "./touch.css";
import type { Texts } from "./i18n";

const stickRadiusPx = 56;

export interface TouchState {
  moveX: number;
  moveZ: number;
  sneaking: boolean;
  throwPressed: boolean;
  pausePressed: boolean;
}

/** A floating thumbstick on the left half of the screen and two buttons on the right. */
export function createTouchControls(texts: Texts): {
  read(): TouchState;
  setVisible(visible: boolean): void;
  setTexts(texts: Texts): void;
} {
  const root = document.createElement("div");
  root.className = "og-touch";
  root.hidden = true;

  const stickArea = document.createElement("div");
  stickArea.className = "og-stick-area";
  const base = document.createElement("div");
  base.className = "og-stick-base";
  const knob = document.createElement("div");
  knob.className = "og-stick-knob";
  base.append(knob);
  stickArea.append(base);

  const makeButton = (className: string) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    root.append(button);
    return button;
  };
  root.append(stickArea);
  const sneakButton = makeButton("og-sneak-button");
  const throwButton = makeButton("og-throw-button");
  const pauseButton = makeButton("og-pause-button");
  pauseButton.textContent = "Ⅱ";
  document.body.append(root);

  function setTexts(next: Texts) {
    sneakButton.textContent = next.sneakButton;
    sneakButton.setAttribute("aria-label", next.sneakButtonLabel);
    throwButton.textContent = next.throwButton;
    throwButton.setAttribute("aria-label", next.throwButtonLabel);
    pauseButton.setAttribute("aria-label", next.pauseButtonLabel);
  }
  setTexts(texts);

  let stickPointer: number | null = null;
  let originX = 0;
  let originY = 0;
  let moveX = 0;
  let moveZ = 0;
  let sneaking = false;
  let throwPressed = false;
  let pausePressed = false;

  const placeKnob = () => {
    knob.style.translate = `${moveX * stickRadiusPx}px ${moveZ * stickRadiusPx}px`;
  };

  stickArea.addEventListener("pointerdown", (event) => {
    if (stickPointer !== null) return;
    event.preventDefault();
    stickPointer = event.pointerId;
    stickArea.setPointerCapture(event.pointerId);
    originX = event.clientX;
    originY = event.clientY;
    base.style.left = `${originX}px`;
    base.style.top = `${originY}px`;
    base.classList.add("og-stick-active");
  });
  stickArea.addEventListener("pointermove", (event) => {
    if (event.pointerId !== stickPointer) return;
    const dx = (event.clientX - originX) / stickRadiusPx;
    const dy = (event.clientY - originY) / stickRadiusPx;
    const length = Math.hypot(dx, dy);
    const scale = length > 1 ? 1 / length : 1;
    moveX = dx * scale;
    moveZ = dy * scale;
    placeKnob();
  });
  const releaseStick = (event: PointerEvent) => {
    if (event.pointerId !== stickPointer) return;
    stickPointer = null;
    moveX = 0;
    moveZ = 0;
    placeKnob();
    base.classList.remove("og-stick-active");
  };
  stickArea.addEventListener("pointerup", releaseStick);
  stickArea.addEventListener("pointercancel", releaseStick);

  const onPress = (button: HTMLButtonElement, action: () => void) =>
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      action();
    });
  onPress(sneakButton, () => setSneaking(!sneaking));
  onPress(throwButton, () => (throwPressed = true));
  onPress(pauseButton, () => (pausePressed = true));
  root.addEventListener("contextmenu", (event) => event.preventDefault());

  function setSneaking(value: boolean) {
    sneaking = value;
    sneakButton.setAttribute("aria-pressed", String(value));
  }
  setSneaking(false);

  return {
    read() {
      const state = { moveX, moveZ, sneaking, throwPressed, pausePressed };
      throwPressed = false;
      pausePressed = false;
      return state;
    },
    setVisible(visible) {
      root.hidden = !visible;
    },
    setTexts,
  };
}
