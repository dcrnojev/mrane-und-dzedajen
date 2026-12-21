import "./hud.css";
import { languageNames, type Language, type Texts } from "./i18n";
import type { SecurityStatus } from "./security";

export interface Overlay {
  title: string;
  body: string[];
  button: string;
  tone?: "plain" | "danger" | "win";
}

/** Language buttons shown on an overlay; picking one re-renders it. */
export interface LanguagePicker {
  current: Language;
  choose(language: Language): void;
}

export function createHud(initialTexts: Texts) {
  let texts = initialTexts;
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
  let lastItems: [boolean, boolean] = [false, false];

  function renderItems() {
    const [hasKey, hasLump] = lastItems;
    items.textContent = [hasKey ? texts.keyItem : "", hasLump ? texts.lumpItem : ""].filter(Boolean).join("  ");
    items.hidden = !hasKey && !hasLump;
  }

  return {
    setTexts(next: Texts) {
      texts = next;
      lastStatus = "";
      renderItems();
    },
    setObjective(text: string) {
      objective.textContent = text;
    },
    setStatus(value: SecurityStatus, alarmSeconds: number, sneaking: boolean) {
      const text =
        value === "alert"
          ? `${texts.status.alert} ${Math.ceil(alarmSeconds)}`
          : texts.status[value] + (sneaking ? texts.sneakingSuffix : "");
      const key = value + text;
      if (key === lastStatus) return;
      lastStatus = key;
      status.textContent = text;
      status.dataset.status = value;
    },
    setItems(hasKey: boolean, hasLump: boolean) {
      lastItems = [hasKey, hasLump];
      renderItems();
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
    /** Shows a full-screen panel; `onClose` runs when its button is pressed. */
    showOverlay({ title, body, button, tone = "plain" }: Overlay, onClose: () => void, languages?: LanguagePicker) {
      panel.replaceChildren();
      panel.dataset.tone = tone;
      if (languages) {
        const picker = document.createElement("div");
        picker.className = "og-languages";
        picker.setAttribute("role", "group");
        picker.setAttribute("aria-label", texts.languageLabel);
        for (const language of Object.keys(languageNames) as Language[]) {
          const choice = document.createElement("button");
          choice.type = "button";
          choice.textContent = languageNames[language];
          choice.lang = language;
          choice.setAttribute("aria-pressed", String(language === languages.current));
          choice.addEventListener("click", () => languages.choose(language));
          picker.append(choice);
        }
        panel.append(picker);
      }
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
