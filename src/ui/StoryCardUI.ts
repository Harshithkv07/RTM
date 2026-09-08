import type { DifficultyName, Preset } from "../data/presets";

export interface StoryCardCallbacks {
  onRide: (difficulty: DifficultyName) => void;
  onBack: () => void;
}

const DIFFICULTIES: DifficultyName[] = ["CHILL", "STANDARD", "VOLATILE"];

function titleCase(s: string): string {
  return s[0] + s.slice(1).toLowerCase();
}

export class StoryCardUI {
  private readonly frame: HTMLElement;
  private readonly preset: Preset;
  private readonly callbacks: StoryCardCallbacks;
  private root: HTMLElement | null = null;
  private selected: DifficultyName;

  constructor(frame: HTMLElement, preset: Preset, callbacks: StoryCardCallbacks) {
    this.frame = frame;
    this.preset = preset;
    this.callbacks = callbacks;
    this.selected = preset.recommendedDifficulty;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen";

    const card = document.createElement("div");
    card.className = "story-card";
    card.style.setProperty("--accent", this.preset.heroColor);

    card.innerHTML = `
      <p class="story-eyebrow">${this.preset.ticker} &middot; ${this.preset.period}</p>
      <h1 class="story-title">${this.preset.title}</h1>
      <p class="story-text">${this.preset.story}</p>
      <div class="difficulty-row"></div>
      <div class="story-actions">
        <button class="ui-btn ui-btn--ghost" data-action="back">Back</button>
        <button class="ui-btn" data-action="ride">Ride it</button>
      </div>
    `;

    const difficultyRow = card.querySelector<HTMLElement>(".difficulty-row")!;
    for (const difficulty of DIFFICULTIES) {
      const chip = document.createElement("button");
      chip.className = "difficulty-chip";
      chip.textContent = titleCase(difficulty);
      if (difficulty === this.selected) chip.classList.add("is-selected");
      chip.addEventListener("click", () => {
        this.selected = difficulty;
        difficultyRow.querySelectorAll(".difficulty-chip").forEach((el) => el.classList.remove("is-selected"));
        chip.classList.add("is-selected");
      });
      difficultyRow.appendChild(chip);
    }

    card
      .querySelector('[data-action="ride"]')!
      .addEventListener("click", () => this.callbacks.onRide(this.selected));
    card.querySelector('[data-action="back"]')!.addEventListener("click", () => this.callbacks.onBack());

    root.appendChild(card);
    this.frame.appendChild(root);
    this.root = root;
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
