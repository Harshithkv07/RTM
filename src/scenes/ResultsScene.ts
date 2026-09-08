import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { PRESETS, type DifficultyName, type Preset } from "../data/presets";
import { getUIFrame } from "../ui/uiRoot";
import { ResultsUI, type ResultsData } from "../ui/ResultsUI";
import { transitionToScene } from "../ui/sceneTransition";

interface ResultsSceneData extends ResultsData {
  presetId?: string;
  difficulty?: DifficultyName;
  /** Carried through so "Retry" can replay an imported chart, not drop to the test track. */
  customPrices?: number[];
}

export class ResultsScene extends Phaser.Scene {
  private resultsUI!: ResultsUI;
  private rideData!: ResultsSceneData;

  constructor() {
    super("ResultsScene");
  }

  init(data: ResultsSceneData): void {
    this.rideData = data;
  }

  create(): void {
    const preset: Preset | undefined = this.rideData.presetId
      ? PRESETS.find((p) => p.id === this.rideData.presetId)
      : undefined;

    this.cameras.main.setBackgroundColor("#111111");
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    const frame = getUIFrame();
    this.resultsUI = new ResultsUI(frame, preset, this.rideData, {
      onRetry: () =>
        transitionToScene(this, "PlayScene", {
          presetId: this.rideData.presetId,
          difficulty: this.rideData.difficulty,
          customPrices: this.rideData.customPrices,
          customTitle: this.rideData.customTitle,
        }),
      onTryAnother: () => transitionToScene(this, "MenuScene"),
      onShare: () => this.share(preset),
    });
    this.resultsUI.mount();

    this.events.once("shutdown", () => this.resultsUI.destroy());
  }

  private share(preset: Preset | undefined): void {
    const ridden = preset?.title ?? this.rideData.customTitle;
    const text = ridden
      ? `I rode ${ridden} on Ride the Markets — score ${this.rideData.score}. Beat me.`
      : `I scored ${this.rideData.score} on Ride the Markets. Beat me.`;

    if (navigator.share) {
      navigator.share({ text }).catch(() => {
        // User cancelled or the share sheet failed - nothing to do.
      });
    }
  }
}
