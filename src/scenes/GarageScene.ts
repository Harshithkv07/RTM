import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { getUIFrame } from "../ui/uiRoot";
import { GarageUI } from "../ui/GarageUI";
import { transitionToScene } from "../ui/sceneTransition";
import { getCompletedMaps, getSelectedVehicleId, getTotals, setSelectedVehicleId } from "../lib/storage";
import { DEFAULT_VEHICLE_ID, VEHICLES } from "../data/vehicles";
import { BikeRenderer } from "../systems/BikeRenderer";

/** Preview canvas size in device pixels — 2x the 340x265 bike framing, for sharp cards. */
const PREVIEW_SIZE = { width: 680, height: 530 };

export class GarageScene extends Phaser.Scene {
  private garageUI!: GarageUI;

  constructor() {
    super("GarageScene");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#0d0f16");
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    const totals = getTotals();
    const progress = {
      totalDistance: totals.totalDistance,
      mapsCompleted: getCompletedMaps().length,
    };

    // Drawn once with the same code that draws the bike in a ride, so the card
    // shows exactly what you'll be riding.
    const previews = new Map<string, string>();
    for (const vehicle of VEHICLES) {
      const canvas = document.createElement("canvas");
      canvas.width = PREVIEW_SIZE.width;
      canvas.height = PREVIEW_SIZE.height;
      BikeRenderer.renderPreview(this, vehicle, canvas);
      previews.set(vehicle.id, canvas.toDataURL("image/png"));
    }

    this.garageUI = new GarageUI(
      getUIFrame(),
      progress,
      previews,
      getSelectedVehicleId() ?? DEFAULT_VEHICLE_ID,
      {
        onSelect: (vehicleId) => setSelectedVehicleId(vehicleId),
        onBack: () => transitionToScene(this, "MenuScene"),
      }
    );
    this.garageUI.mount();

    this.events.once("shutdown", () => this.garageUI.destroy());
  }
}
