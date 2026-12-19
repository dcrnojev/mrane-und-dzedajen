import "./hud.css";
import type { SecurityStatus } from "./security";

export interface Overlay {
  title: string;
  body: string[];
  button: string;
  tone?: "plain" | "danger" | "win";
}

const statusText: Record<SecurityStatus, string> = { hidden: "SKRIVEN", suspicious: "SUMNJA", alert: "UZBUNA" };

export function createHud() {
  const top = document.createElement("div");
  top.className = "og-top";
  const objective = document.createElement("div");
  objective.className = "og-objective";
  const row = document.createElement("div");
  row.className = "og-row";
  const status = document.createElement("div");
  status.className = "og-status";
  const items = document.createElement("div");
  items.className = "og-items";
  row.append(status, items);
  top.append(objective, row);

  const toast = document.createElement("div");
  toast.className = "og-toast";

  const overlay = document.createElement("div");
  overlay.className = "og-overlay";
  overlay.hidden = true;
  const panel = document.createElement("div");
  panel.className = "og-panel";
  overlay.append(panel);

  const flash = document.createElement("div");
  flash.className = "og-flash";

  document.body.append(top, toast, flash, overlay);

  let toastTimer = 0;
  let lastStatus = "";

  return {
    setObjective(text: string) {
      objective.textContent = text;
    },
    setStatus(value: SecurityStatus, alarmSeconds: number, sneaking: boolean) {
      const text =
        value === "alert" ? `${statusText.alert} ${Math.ceil(alarmSeconds)}` : statusText[value] + (sneaking ? " · šuljaš se" : "");
      const key = value + text;
      if (key === lastStatus) return;
      lastStatus = key;
      status.textContent = text;
      status.dataset.status = value;
    },
    setItems(hasKey: boolean, hasLump: boolean) {
      items.textContent = [hasKey ? "🔑 ključ" : "", hasLump ? "🧂 Grudva" : ""].filter(Boolean).join("  ");
      items.hidden = !hasKey && !hasLump;
    },
    showToast(text: string, seconds = 2.5) {
      toast.textContent = text;
      toast.classList.add("og-visible");
      toastTimer = seconds;
    },
    flash(color: string) {
      flash.style.background = color;
      flash.classList.remove("og-flashing");
      void flash.offsetWidth;
      flash.classList.add("og-flashing");
    },
    update(dt: number) {
      if (toastTimer <= 0) return;
      toastTimer -= dt;
      if (toastTimer <= 0) toast.classList.remove("og-visible");
    },
    /** Shows a full-screen panel; resolves when its button is pressed. */
    showOverlay({ title, body, button, tone = "plain" }: Overlay, onClose: () => void) {
      panel.replaceChildren();
      panel.dataset.tone = tone;
      const heading = document.createElement("h1");
      heading.textContent = title;
      panel.append(heading);
      for (const line of body) {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        panel.append(paragraph);
      }
      const action = document.createElement("button");
      action.type = "button";
      action.textContent = button;
      action.addEventListener("click", () => {
        overlay.hidden = true;
        onClose();
      });
      panel.append(action);
      overlay.hidden = false;
      action.focus();
    },
    get overlayOpen() {
      return !overlay.hidden;
    },
  };
}

export type Hud = ReturnType<typeof createHud>;
