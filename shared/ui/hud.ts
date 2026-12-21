import "./base.css";

/** Adds the "back to menu" link every game shows. Games live at `games/<id>/`, two levels below the menu. */
export function addMenuLink(): void {
  const link = document.createElement("a");
  link.className = "hud-menu-link";
  link.href = "../../";
  link.textContent = "← Menu";
  document.body.appendChild(link);
}

/** Shows a short line of help, such as the controls, at the bottom of the screen. Returns it so its text can change. */
export function addHint(text: string): HTMLElement {
  const hint = document.createElement("div");
  hint.className = "hud-hint";
  hint.textContent = text;
  document.body.appendChild(hint);
  return hint;
}
