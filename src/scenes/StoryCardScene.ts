import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { PRESETS } from "../data/presets";
import { getUIFrame } from "../ui/uiRoot";
import { StoryCardUI } from "../ui/StoryCardUI";
import { transitionToScene } from "../ui/sceneTransition";

interface StoryCardSceneData {
  presetId: string;
}

export class StoryCardScene extends Phaser.Scene {
  private storyUI!: StoryCardUI;
  private presetId!: string;

  constructor() {
    super("StoryCardScene");
  }

  init(data: StoryCardSceneData): void {
    this.presetId = data.presetId;
  }

  create(): void {
    const preset = PRESETS.find((p) => p.id === this.presetId);
    if (!preset) {
      transitionToScene(this, "MenuScene");
      return;
    }

    this.cameras.main.setBackgroundColor("#111111");
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    const frame = getUIFrame();
    this.storyUI = new StoryCardUI(frame, preset, {
      onRide: (difficulty) => transitionToScene(this, "PlayScene", { presetId: preset.id, difficulty }),
      onBack: () => transitionToScene(this, "MenuScene"),
    });
    this.storyUI.mount();

    this.events.once("shutdown", () => this.storyUI.destroy());
  }
}
