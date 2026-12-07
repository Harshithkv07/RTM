export interface PauseCallbacks {
  onResume: () => void;
  onQuit: () => void;
}

/** Same backdrop/panel styling as SettingsUI — a second small modal, not a new visual language. */
export class PauseUI {
  private readonly frame: HTMLElement;
  private readonly callbacks: PauseCallbacks;
  private root: HTMLElement | null = null;

  constructor(frame: HTMLElement, callbacks: PauseCallbacks) {
    this.frame = frame;
    this.callbacks = callbacks;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "settings-backdrop";

    root.innerHTML = `
      <div class="settings-panel">
        <h2 class="settings-title">Paused</h2>
        <div class="settings-actions">
          <button class="ui-btn" data-action="resume">Resume</button>
          <button class="ui-btn ui-btn--ghost" data-action="quit">Quit to menu</button>
        </div>
      </div>
    `;

    root.querySelector('[data-action="resume"]')!.addEventListener("click", () => this.callbacks.onResume());
    root.querySelector('[data-action="quit"]')!.addEventListener("click", () => this.callbacks.onQuit());
    // Backdrop tap resumes rather than quitting — quitting should always be an explicit choice.
    root.addEventListener("click", (e) => {
      if (e.target === root) this.callbacks.onResume();
    });

    this.frame.appendChild(root);
    this.root = root;
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
