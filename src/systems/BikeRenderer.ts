import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import type { Bike } from "./Bike";
import type { Vehicle } from "../data/vehicles";

const COLORS = {
  wheelFill: 0x161616,
  wheelRim: 0x444444,
  spoke: 0x3a3a3a,
  suspension: 0x666666,
  chassis: 0xff5a36,
  chassisEdge: 0xc23f22,
  torso: 0x2a2f38,
  head: 0xf5f0e6,
  visor: 0x1a1a1a,
};

const SPOKE_COUNT = 5;

export class BikeRenderer {
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(10);
  }

  draw(bike: Bike): void {
    const g = this.graphics;
    g.clear();

    const half = bike.vehicle.handling.WHEELBASE / 2;
    this.drawSuspensionStrut(bike.chassis, bike.wheelRear, -half);
    this.drawSuspensionStrut(bike.chassis, bike.wheelFront, half);
    this.drawWheel(bike.wheelRear, bike.vehicle);
    this.drawWheel(bike.wheelFront, bike.vehicle);
    this.drawChassisAndRider(bike);
  }

  // Draws from the ACTUAL suspension mount point on the chassis (matching the
  // Matter constraint's local anchor, {mountLocalX, CHASSIS_HEIGHT/2}), not the
  // compound body's centroid — the centroid sits inside the torso (pulled up by
  // its mass), so a strut drawn from there was mostly hidden under the torso/
  // chassis fill with barely a stub visible near the wheel.
  private drawSuspensionStrut(chassis: MatterJS.BodyType, wheel: MatterJS.BodyType, mountLocalX: number): void {
    const localY = TUNING.BIKE.CHASSIS_HEIGHT / 2;
    const cos = Math.cos(chassis.angle);
    const sin = Math.sin(chassis.angle);
    const mountX = chassis.position.x + mountLocalX * cos - localY * sin;
    const mountY = chassis.position.y + mountLocalX * sin + localY * cos;

    this.graphics.lineStyle(4, COLORS.suspension, 1);
    this.graphics.lineBetween(mountX, mountY, wheel.position.x, wheel.position.y);
  }

  private drawWheel(wheel: MatterJS.BodyType, vehicle: Vehicle): void {
    const g = this.graphics;
    const r = vehicle.handling.WHEEL_RADIUS;

    g.save();
    g.translateCanvas(wheel.position.x, wheel.position.y);
    g.rotateCanvas(wheel.angle);

    g.fillStyle(COLORS.wheelFill, 1);
    g.fillCircle(0, 0, r);

    g.lineStyle(2, COLORS.spoke, 1);
    for (let i = 0; i < SPOKE_COUNT; i++) {
      const a = (i / SPOKE_COUNT) * Math.PI * 2;
      g.lineBetween(0, 0, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
    }

    g.lineStyle(4, vehicle.colors.wheelRim, 1);
    g.strokeCircle(0, 0, r);

    g.restore();
  }

  private drawChassisAndRider(bike: Bike): void {
    const g = this.graphics;
    const cfg = { ...TUNING.BIKE, ...bike.vehicle.handling };
    const colors = bike.vehicle.colors;

    g.save();
    g.translateCanvas(bike.chassis.position.x, bike.chassis.position.y);
    g.rotateCanvas(bike.chassis.angle);

    g.fillStyle(colors.chassis, 1);
    g.lineStyle(3, colors.chassisEdge, 1);
    g.fillRoundedRect(
      -cfg.CHASSIS_WIDTH / 2,
      -cfg.CHASSIS_HEIGHT / 2,
      cfg.CHASSIS_WIDTH,
      cfg.CHASSIS_HEIGHT,
      cfg.CHASSIS_HEIGHT / 2
    );
    g.strokeRoundedRect(
      -cfg.CHASSIS_WIDTH / 2,
      -cfg.CHASSIS_HEIGHT / 2,
      cfg.CHASSIS_WIDTH,
      cfg.CHASSIS_HEIGHT,
      cfg.CHASSIS_HEIGHT / 2
    );

    const torsoTop = -(cfg.CHASSIS_HEIGHT / 2 + cfg.TORSO_HEIGHT);
    g.fillStyle(colors.torso, 1);
    g.fillRoundedRect(-cfg.TORSO_WIDTH / 2, torsoTop, cfg.TORSO_WIDTH, cfg.TORSO_HEIGHT, cfg.TORSO_WIDTH / 2);

    const headCenterY = -(cfg.CHASSIS_HEIGHT / 2 + cfg.TORSO_HEIGHT + cfg.HEAD_RADIUS);
    g.fillStyle(COLORS.head, 1);
    g.fillCircle(0, headCenterY, cfg.HEAD_RADIUS);
    g.fillStyle(COLORS.visor, 1);
    g.fillRect(-cfg.HEAD_RADIUS * 0.55, headCenterY - 3, cfg.HEAD_RADIUS * 1.1, 7);

    g.restore();
  }

  destroy(): void {
    this.graphics.destroy();
  }
}
