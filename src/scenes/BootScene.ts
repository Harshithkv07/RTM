import Phaser from "phaser";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#0d0f16");

    this.add
      .text(this.scale.width / 2, this.scale.height / 2, "Ride the Markets", {
        fontFamily: "sans-serif",
        fontSize: "64px",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    const hasDirectPreset = new URLSearchParams(window.location.search).has("preset");
    const nextScene = hasDirectPreset ? "PlayScene" : "MenuScene";

    this.time.delayedCall(400, () => this.scene.start(nextScene));
  }
}
