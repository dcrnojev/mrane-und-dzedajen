import "./touch.css";
import { itemLabels, type ItemKind } from "./items";

type Action = "gas" | "brake" | "drift" | "item" | "honk" | "pause";

function createStick(root: HTMLElement) {
  const pad = document.createElement("div");
  pad.className = "kk-stick";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", "Steer left or right, push up for gas, pull down to brake and reverse");
  const knob = document.createElement("span");
  pad.appendChild(knob);
  root.appendChild(pad);

  let pointer: number | undefined;
  let steer = 0;
  let throttle = 0;

  function reset() {
    pointer = undefined;
    steer = throttle = 0;
    knob.style.translate = "0 0";
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const rect = pad.getBoundingClientRect();
    const reach = rect.width * 0.34;
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    const scale = Math.max(reach, Math.hypot(x, y));
    const dx = x / scale;
    const dy = y / scale;
    steer = Math.abs(dx) < 0.12 ? 0 : dx;
    throttle = Math.abs(dy) < 0.12 ? 0 : -dy;
    const travel = rect.width * 0.26;
    knob.style.translate = steer * travel + "px " + -throttle * travel + "px";
  }

  pad.addEventListener("pointerdown", (event) => {
    if (pointer !== undefined || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    pad.setPointerCapture(pointer);
    move(event);
  });
  pad.addEventListener("pointermove", move);

  function release(event: PointerEvent) {
    if (event.pointerId === pointer) reset();
  }
  pad.addEventListener("pointerup", release);
  pad.addEventListener("pointercancel", release);
  pad.addEventListener("lostpointercapture", release);

  return {
    reset,
    get steer() {
      return steer;
    },
    get throttle() {
      return throttle;
    },
  };
}

export function createTouchControls(signal: AbortSignal) {
  const root = document.createElement("div");
  root.className = "kk-controls";
  const stick = createStick(root);
  const held = new Map<number, Action>();
  const pressed = new Set<Action>();
  let accelerating = false;

  function button(action: Action, label: string, description = label) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "kk-" + action + "-button";
    node.textContent = label;
    node.setAttribute("aria-label", description);
    root.appendChild(node);

    // Secondary fingers don't generate clicks. Track each contact independently.
    node.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      node.setPointerCapture(event.pointerId);
      held.set(event.pointerId, action);
      pressed.add(action);
      if (action === "gas") accelerating = !accelerating;
      highlight();
    });
    const release = (event: PointerEvent) => {
      if (held.delete(event.pointerId)) highlight();
    };
    node.addEventListener("pointerup", release);
    node.addEventListener("pointercancel", release);
    node.addEventListener("lostpointercapture", release);
    return node;
  }

  const buttons = {
    gas: button("gas", "Gas", "Toggle automatic acceleration"),
    brake: button("brake", "Brake", "Brake and reverse"),
    drift: button("drift", "Drift", "Drift or perform an air trick"),
    item: button("item", "Item"),
    honk: button("honk", "Honk"),
    pause: button("pause", "Ⅱ", "Pause"),
  };
  document.body.appendChild(root);

  function down(action: Action) {
    for (const contact of held.values()) if (contact === action) return true;
    return false;
  }

  function highlight() {
    for (const action of Object.keys(buttons) as Action[]) {
      buttons[action].classList.toggle("kk-held", down(action));
    }
    buttons.gas.setAttribute("aria-pressed", String(accelerating));
    buttons.gas.textContent = accelerating ? "Gas on" : "Gas";
  }

  function releaseAll() {
    stick.reset();
    held.clear();
    pressed.clear();
    highlight();
  }
  window.addEventListener("blur", releaseAll, { signal });
  matchMedia("(orientation: portrait)").addEventListener("change", releaseAll, { signal });
  document.addEventListener("visibilitychange", releaseAll, { signal });
  signal.addEventListener("abort", () => root.remove(), { once: true });
  root.addEventListener("contextmenu", (event) => event.preventDefault());
  highlight();

  return {
    read() {
      const state = {
        steer: stick.steer,
        throttle: down("brake") ? -1 : accelerating && stick.throttle >= 0 ? 1 : stick.throttle,
        drift: down("drift"),
        trick: pressed.has("drift"),
        useItem: pressed.has("item"),
        honk: pressed.has("honk"),
        pause: pressed.has("pause"),
      };
      pressed.clear();
      return state;
    },
    setVisible(visible: boolean) {
      if (root.hidden === !visible) return;
      root.hidden = !visible;
      if (!visible) releaseAll();
    },
    setItem(item: ItemKind | null) {
      const label = item ? itemLabels[item] : "Item";
      if (buttons.item.textContent === label) return;
      buttons.item.textContent = label;
      buttons.item.setAttribute("aria-label", "Use " + label);
      buttons.item.classList.toggle("kk-ready", item !== null);
    },
  };
}

export type TouchControls = ReturnType<typeof createTouchControls>;
