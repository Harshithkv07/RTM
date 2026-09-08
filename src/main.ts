import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { PlayScene } from "./scenes/PlayScene";
import { TerrainDebugScene } from "./scenes/TerrainDebugScene";
import { TUNING } from "./config/tuning";

const debugTerrain = new URLSearchParams(window.location.search).get("debug") === "terrain";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  width: 1080,
  height: 1920,
  backgroundColor: "#111111",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: "matter",
    matter: {
      gravity: { x: 0, y: TUNING.WORLD.GRAVITY_Y },
      debug: true,
    },
  },
  scene: debugTerrain ? [TerrainDebugScene] : [BootScene, PlayScene],
};

new Phaser.Game(config);
