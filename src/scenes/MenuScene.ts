import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { getUIFrame } from "../ui/uiRoot";
import { MenuUI } from "../ui/MenuUI";
import { SettingsUI } from "../ui/SettingsUI";
import { transitionToScene } from "../ui/sceneTransition";

export class MenuScene extends Phaser.Scene {
  private menuUI!: MenuUI;
  private settingsUI: SettingsUI | null = null;

  constructor() {
    super("MenuScene");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#111111");
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    const frame = getUIFrame();
    this.menuUI = new MenuUI(frame, {
      onSelectPreset: (presetId) => transitionToScene(this, "StoryCardScene", { presetId }),
      onOpenSettings: () => this.openSettings(frame),
      onImportChart: () => transitionToScene(this, "ImportPhotoScene"),
    });
    this.menuUI.mount();

    this.events.once("shutdown", () => {
      this.menuUI.destroy();
      this.settingsUI?.destroy();
      this.settingsUI = null;
    });
  }

  private openSettings(frame: HTMLElement): void {
    if (this.settingsUI) return;
    this.settingsUI = new SettingsUI(frame, {
      onClose: () => {
        this.settingsUI?.destroy();
        this.settingsUI = null;
      },
    });
    this.settingsUI.mount();
  }
}
