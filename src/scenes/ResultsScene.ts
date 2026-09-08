import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { PRESETS, type DifficultyName, type Preset } from "../data/presets";
import { getUIFrame } from "../ui/uiRoot";
import { ResultsUI, type ResultsData } from "../ui/ResultsUI";
import { transitionToScene } from "../ui/sceneTransition";
import { shareRideCard } from "../ui/shareCard";

interface ResultsSceneData extends ResultsData {
  presetId?: string;
  difficulty?: DifficultyName;
  ridePath?: { x: number; y: number }[];
  vehicleName?: string;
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
        }),
      onTryAnother: () => transitionToScene(this, "MenuScene"),
      onShare: () => this.share(preset),
    });
    this.resultsUI.mount();

    this.events.once("shutdown", () => this.resultsUI.destroy());
  }

  private share(preset: Preset | undefined): void {
    const ridden = preset?.title;
    const text = ridden
      ? `I rode ${ridden} on Ride the Markets — score ${this.rideData.score}. Beat me.`
      : `I scored ${this.rideData.score} on Ride the Markets. Beat me.`;

    void shareRideCard(
      {
        preset,
        score: this.rideData.score,
        distancePct: this.rideData.distancePct,
        crashes: this.rideData.crashes,
        timeMs: this.rideData.timeMs,
        vehicleName: this.rideData.vehicleName ?? "",
        path: this.rideData.ridePath ?? [],
      },
      text
    );
  }
}
