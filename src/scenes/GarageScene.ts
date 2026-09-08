import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { getUIFrame } from "../ui/uiRoot";
import { GarageUI } from "../ui/GarageUI";
import { transitionToScene } from "../ui/sceneTransition";
import { getCompletedMaps, getSelectedVehicleId, getTotals, setSelectedVehicleId } from "../lib/storage";
import { DEFAULT_VEHICLE_ID } from "../data/vehicles";

export class GarageScene extends Phaser.Scene {
  private garageUI!: GarageUI;

  constructor() {
    super("GarageScene");
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#111111");
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    const totals = getTotals();
    const progress = {
      totalDistance: totals.totalDistance,
      mapsCompleted: getCompletedMaps().length,
    };

    this.garageUI = new GarageUI(
      getUIFrame(),
      progress,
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
