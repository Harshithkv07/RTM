import Phaser from "phaser";
import "./ui/ui.css";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { StoryCardScene } from "./scenes/StoryCardScene";
import { PlayScene } from "./scenes/PlayScene";
import { ResultsScene } from "./scenes/ResultsScene";
import { GarageScene } from "./scenes/GarageScene";
import { TerrainDebugScene } from "./scenes/TerrainDebugScene";
import { TUNING } from "./config/tuning";

const debugTerrain = new URLSearchParams(window.location.search).get("debug") === "terrain";

function resolveScenes(): Phaser.Types.Scenes.SceneType[] {
  if (debugTerrain) return [TerrainDebugScene];
  return [BootScene, MenuScene, StoryCardScene, GarageScene, PlayScene, ResultsScene];
}

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  // Landscape, like the reference: a side-scroller needs to see the track ahead,
  // and portrait showed barely a bike-length of it.
  width: 1920,
  height: 1080,
  backgroundColor: "#0d0f16",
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
