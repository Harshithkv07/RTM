import Phaser from "phaser";
import "./ui/ui.css";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { StoryCardScene } from "./scenes/StoryCardScene";
import { PlayScene } from "./scenes/PlayScene";
import { ResultsScene } from "./scenes/ResultsScene";
import { TerrainDebugScene } from "./scenes/TerrainDebugScene";
import { TUNING } from "./config/tuning";

const params = new URLSearchParams(window.location.search);
const debugTerrain = params.get("debug") === "terrain";
const directPreset = params.get("preset") !== null;

function resolveScenes(): Phaser.Types.Scenes.SceneType[] {
  if (debugTerrain) return [TerrainDebugScene];
  if (directPreset) return [PlayScene, ResultsScene];
  return [BootScene, MenuScene, StoryCardScene, PlayScene, ResultsScene];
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
      debug: true,
    },
  },
  scene: resolveScenes(),
};

new Phaser.Game(config);
