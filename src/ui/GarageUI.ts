import { VEHICLES, describeUnlock, isVehicleUnlocked, type UnlockProgress } from "../data/vehicles";

export interface GarageCallbacks {
  onSelect: (vehicleId: string) => void;
  onBack: () => void;
}

export class GarageUI {
  private readonly frame: HTMLElement;
  private readonly callbacks: GarageCallbacks;
  private readonly progress: UnlockProgress;
  /** Vehicle id -> image URL of the bike as drawn in-game. */
  private readonly previews: Map<string, string>;
  private selectedId: string;
  private root: HTMLElement | null = null;

  constructor(
    frame: HTMLElement,
    progress: UnlockProgress,
    previews: Map<string, string>,
    selectedId: string,
    callbacks: GarageCallbacks
  ) {
    this.frame = frame;
    this.progress = progress;
    this.previews = previews;
    this.selectedId = selectedId;
    this.callbacks = callbacks;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen garage-screen";
    this.frame.appendChild(root);
    this.root = root;
    this.render();
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }

  private render(): void {
    const root = this.root;
    if (!root) return;
    root.replaceChildren();

    const unlockedCount = VEHICLES.filter((v) => isVehicleUnlocked(v, this.progress)).length;

    const header = document.createElement("div");
    header.className = "garage-header";
    header.innerHTML = `
      <h1 class="garage-title">Garage</h1>
      <p class="garage-sub">${unlockedCount} of ${VEHICLES.length} unlocked &middot; ${Math.round(
        this.progress.totalDistance / 1000
      )}k ridden &middot; ${this.progress.mapsCompleted} maps finished</p>
    `;
    root.appendChild(header);

    const list = document.createElement("div");
    list.className = "garage-list";

    for (const vehicle of VEHICLES) {
      const unlocked = isVehicleUnlocked(vehicle, this.progress);
      const selected = vehicle.id === this.selectedId;

      const card = document.createElement("button");
      card.className = `garage-card${unlocked ? "" : " is-locked"}${selected ? " is-selected" : ""}`;
      card.style.setProperty("--accent", `#${vehicle.colors.chassis.toString(16).padStart(6, "0")}`);
      card.disabled = !unlocked;

      const preview = this.previews.get(vehicle.id);
      card.innerHTML = `
        ${preview ? `<img class="garage-card-preview" src="${preview}" alt="" />` : ""}
        <span class="garage-card-top">
          <span class="garage-card-name">${vehicle.name}</span>
          ${selected ? `<span class="garage-badge">Riding</span>` : ""}
          ${!unlocked ? `<span class="garage-badge garage-badge--locked">Locked</span>` : ""}
        </span>
        <span class="garage-card-blurb">${vehicle.blurb}</span>
        <span class="garage-card-stats"></span>
        ${unlocked ? "" : `<span class="garage-card-unlock">${describeUnlock(vehicle, this.progress)}</span>`}
      `;

      const stats = card.querySelector<HTMLElement>(".garage-card-stats")!;
      stats.append(
        bar("Power", vehicle.handling.MOTOR_TORQUE, 4.2),
        bar("Air", vehicle.handling.AIR_ROTATION_TORQUE, 5),
        bar("Weight", vehicle.handling.CHASSIS_MASS, 2.6)
      );

      if (unlocked) {
        card.addEventListener("click", () => {
          this.selectedId = vehicle.id;
          this.callbacks.onSelect(vehicle.id);
          this.render();
        });
      }

      list.appendChild(card);
    }

    root.appendChild(list);

    const actions = document.createElement("div");
    actions.className = "garage-actions";
    const back = document.createElement("button");
    back.className = "ui-btn";
    back.textContent = "Back to maps";
    back.addEventListener("click", () => this.callbacks.onBack());
    actions.appendChild(back);
    root.appendChild(actions);
  }
}

function bar(label: string, value: number, max: number): HTMLElement {
  const wrap = document.createElement("span");
  wrap.className = "garage-stat";
  const pct = Math.max(4, Math.min(100, (value / max) * 100));
  wrap.innerHTML = `<span class="garage-stat-label">${label}</span><span class="garage-stat-track"><span class="garage-stat-fill" style="width:${pct}%"></span></span>`;
  return wrap;
}
