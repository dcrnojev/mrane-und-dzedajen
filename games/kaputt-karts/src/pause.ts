import { siteVersion } from "#shared/ui/version";
import "./pause.css";
import type { MenuInput } from "./input";

export interface PauseMenu {
  /** Adds a row above Menu, such as a settings toggle; returns the button so the caller can relabel it. */
  addButton(label: string, onSelect: (button: HTMLButtonElement) => void): HTMLButtonElement;
  isOpen(): boolean;
  /** Moves focus and presses rows from gamepad input; call every frame while open. */
  navigate(menu: MenuInput): void;
  toggle(): void;
}

export function createPauseMenu(restart: () => void, home: () => void, signal: AbortSignal): PauseMenu {
  const overlay = document.createElement("div");
  overlay.className = "kk-pause";

  const panel = document.createElement("div");
  panel.className = "kk-pause-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "kk-pause-title");
  overlay.appendChild(panel);

  const title = document.createElement("h2");
  title.id = "kk-pause-title";
  title.textContent = "Paused";
  panel.appendChild(title);

  const rows = document.createElement("div");
  rows.className = "kk-pause-rows";
  panel.appendChild(rows);

  const version = document.createElement("p");
  version.className = "kk-pause-version";
  version.textContent = siteVersion;
  panel.appendChild(version);
  document.body.appendChild(overlay);

  let open = false;

  const setOpen = (value: boolean) => {
    open = value;
    overlay.classList.toggle("kk-pause-open", open);

    if (open) {
      focusableRows()[0]?.focus();
      return;
    }

    // Leaving focus on a hidden button would let Space or Enter press it mid-race.
    const focused = document.activeElement;

    if (focused instanceof HTMLElement && overlay.contains(focused)) focused.blur();
  };

  const focusableRows = () => [...rows.querySelectorAll<HTMLElement>("button, a")];

  const moveFocus = (step: number) => {
    const focusables = focusableRows();
    const current = focusables.findIndex((row) => row === document.activeElement);
    const next = current === -1 ? 0 : (current + step + focusables.length) % focusables.length;
    focusables[next]?.focus();
  };

  const menuLink = document.createElement("a");
  menuLink.href = "../../";
  menuLink.textContent = "Menu";
  rows.appendChild(menuLink);

  const addButton = (label: string, onSelect: (button: HTMLButtonElement) => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => onSelect(button));
    rows.insertBefore(button, menuLink);
    return button;
  };

  addButton("Resume", () => setOpen(false));
  addButton("Restart", restart);
  addButton("Race menu", home);
  signal.addEventListener("abort", () => overlay.remove(), { once: true });

  panel.addEventListener("keydown", (event) => {
    if (event.code !== "ArrowUp" && event.code !== "ArrowDown") return;

    event.preventDefault();
    moveFocus(event.code === "ArrowUp" ? -1 : 1);
  });

  return {
    addButton,
    isOpen: () => open,
    navigate(menu) {
      if (!open) return;

      if (menu.move !== 0) moveFocus(menu.move);

      if (menu.confirm) {
        const focused = focusableRows().find((row) => row === document.activeElement);

        if (focused) focused.click();
        else moveFocus(0);
      }

      if (menu.back) setOpen(false);
    },
    toggle: () => setOpen(!open),
  };
}
