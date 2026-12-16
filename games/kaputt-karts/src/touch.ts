import "./touch.css";
import { itemLabels, type ItemKind } from "./items";

type Action = "left" | "right" | "gas" | "brake" | "drift" | "item" | "honk" | "pause";

export function createTouchControls() {
  const root = document.createElement("div");
  root.className = "kk-controls";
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
    node.addEventListener("pointermove", (event) => {
      if (!held.has(event.pointerId) || (action !== "left" && action !== "right")) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (target !== buttons.left && target !== buttons.right) return;
      held.set(event.pointerId, target === buttons.left ? "left" : "right");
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
    left: button("left", "❮", "Steer left"),
    right: button("right", "❯", "Steer right"),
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
    held.clear();
    pressed.clear();
    highlight();
  }
  window.addEventListener("blur", releaseAll);
  document.addEventListener("visibilitychange", releaseAll);
  root.addEventListener("contextmenu", (event) => event.preventDefault());
  highlight();

  return {
    read() {
      const state = {
        steer: Number(down("right")) - Number(down("left")),
        throttle: down("brake") ? -1 : Number(accelerating),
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
