import Phaser from "phaser";
import "./ui/ui.css";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { StoryCardScene } from "./scenes/StoryCardScene";
import { PlayScene } from "./scenes/PlayScene";
import { ResultsScene } from "./scenes/ResultsScene";
import { ImportPhotoScene } from "./scenes/ImportPhotoScene";
import { TerrainDebugScene } from "./scenes/TerrainDebugScene";
import { TUNING } from "./config/tuning";

const debugTerrain = new URLSearchParams(window.location.search).get("debug") === "terrain";

function resolveScenes(): Phaser.Types.Scenes.SceneType[] {
  if (debugTerrain) return [TerrainDebugScene];
  return [BootScene, MenuScene, StoryCardScene, ImportPhotoScene, PlayScene, ResultsScene];
}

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
      debug: false,
    },
  },
  scene: resolveScenes(),
};

new Phaser.Game(config);
