import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { getUIFrame } from "./uiRoot";
import { vibrate, HapticPatterns } from "../systems/Haptics";

export function transitionToScene(scene: Phaser.Scene, key: string, data?: object): void {
  const half = TUNING.UI.TRANSITION_MS / 2;

  vibrate(HapticPatterns.SCENE_CHANGE);
  scene.cameras.main.fadeOut(half, 0, 0, 0);
  getUIFrame()
    .querySelectorAll(".ui-screen")
    .forEach((el) => el.classList.add("ui-fade-out"));

  scene.time.delayedCall(half, () => {
    scene.scene.start(key, data);
  });
}
