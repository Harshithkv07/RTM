import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { getUIFrame } from "../ui/uiRoot";
import { ImportUI } from "../ui/ImportUI";
import { transitionToScene } from "../ui/sceneTransition";

export class ImportPhotoScene extends Phaser.Scene {
  private importUI!: ImportUI;

  constructor() {
    super("ImportPhotoScene");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#111111");
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    this.importUI = new ImportUI(getUIFrame(), {
      onRide: (prices, title) => transitionToScene(this, "PlayScene", { customPrices: prices, customTitle: title }),
      onBack: () => transitionToScene(this, "MenuScene"),
    });
    this.importUI.mount();

    this.events.once("shutdown", () => this.importUI.destroy());
  }
}
