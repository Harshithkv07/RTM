import { getSettings, resetProgress, setSettings } from "../lib/storage";

export interface SettingsCallbacks {
  onClose: () => void;
}

export class SettingsUI {
  private readonly frame: HTMLElement;
  private readonly callbacks: SettingsCallbacks;
  private root: HTMLElement | null = null;

  constructor(frame: HTMLElement, callbacks: SettingsCallbacks) {
    this.frame = frame;
    this.callbacks = callbacks;
  }

  mount(): void {
    const settings = getSettings();
    const root = document.createElement("div");
    root.className = "settings-backdrop";

    root.innerHTML = `
      <div class="settings-panel">
        <h2 class="settings-title">Settings</h2>
        <div class="settings-row">
          <span>Sound</span>
          <button class="settings-toggle ${settings.sound ? "is-on" : ""}" data-toggle="sound"></button>
        </div>
        <div class="settings-row">
          <span>Haptics</span>
          <button class="settings-toggle ${settings.haptics ? "is-on" : ""}" data-toggle="haptics"></button>
        </div>
        <div class="settings-actions">
          <button class="ui-btn settings-danger" data-action="reset">Reset progress</button>
          <button class="ui-btn ui-btn--ghost" data-action="close">Close</button>
        </div>
      </div>
    `;

    root.querySelectorAll<HTMLButtonElement>("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggle as "sound" | "haptics";
        const updated = setSettings({ [key]: !getSettings()[key] });
        btn.classList.toggle("is-on", updated[key]);
      });
    });

    root.querySelector('[data-action="reset"]')!.addEventListener("click", () => {
      if (window.confirm("Reset all best scores and totals? This can't be undone.")) {
        resetProgress();
      }
    });

    root.querySelector('[data-action="close"]')!.addEventListener("click", () => this.callbacks.onClose());
    root.addEventListener("click", (e) => {
      if (e.target === root) this.callbacks.onClose();
    });

    this.frame.appendChild(root);
    this.root = root;
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
