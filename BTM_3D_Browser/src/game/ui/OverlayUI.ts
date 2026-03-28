export interface UIActionButton {
  id: string;
  label: string;
  tone?: "primary" | "secondary" | "danger";
  disabled?: boolean;
}

export interface UpgradeCardSnapshot {
  key: string;
  label: string;
  description: string;
  level: number;
  maxLevel: number;
  cost: number;
  disabled: boolean;
}

export interface UISnapshot {
  locationLabel: string;
  objective: string;
  missionLines: string[];
  prompt: string | null;
  banner: string | null;
  stats: Array<{ label: string; value: string }>;
  inventoryOpen: boolean;
  inventoryLines: string[];
  dialogue:
    | {
        title: string;
        lines: string[];
        confirmAction: string;
        confirmLabel: string;
      }
    | null;
  sidePanel:
    | {
        eyebrow?: string;
        title: string;
        notes: string[];
        buttons: UIActionButton[];
      }
    | null;
  upgradePanel:
    | {
        title: string;
        cards: UpgradeCardSnapshot[];
        closeAction: string;
      }
    | null;
  mobileWarning: string | null;
}

export interface OverlayUIOptions {
  root: HTMLElement;
  onAction: (actionId: string) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function buttonMarkup(button: UIActionButton): string {
  const tone = button.tone ?? "secondary";
  return `
    <button
      class="ui-button ui-button--${tone}"
      data-action="${escapeHtml(button.id)}"
      ${button.disabled ? "disabled" : ""}
    >
      ${escapeHtml(button.label)}
    </button>
  `;
}

export class OverlayUI {
  private readonly root: HTMLElement;
  private readonly onAction: (actionId: string) => void;
  private lastSignature = "";

  constructor(options: OverlayUIOptions) {
    this.root = options.root;
    this.onAction = options.onAction;
    this.root.addEventListener("click", (event) => {
      const target = event.target as HTMLElement | null;
      const actionId = target?.closest<HTMLElement>("[data-action]")?.dataset.action;
      if (actionId) {
        this.onAction(actionId);
      }
    });
  }

  render(snapshot: UISnapshot): void {
    const signature = JSON.stringify(snapshot);
    if (signature === this.lastSignature) {
      return;
    }
    this.lastSignature = signature;

    const statsMarkup = snapshot.stats
      .map(
        (stat) => `
          <div class="hud-chip">
            <span class="hud-chip__label">${escapeHtml(stat.label)}</span>
            <span class="hud-chip__value">${escapeHtml(stat.value)}</span>
          </div>
        `,
      )
      .join("");

    const missionMarkup = snapshot.missionLines
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");

    const sidePanelMarkup = snapshot.sidePanel
      ? `
          <aside class="side-panel">
            ${snapshot.sidePanel.eyebrow ? `<p class="side-panel__eyebrow">${escapeHtml(snapshot.sidePanel.eyebrow)}</p>` : ""}
            <h2 class="side-panel__title">${escapeHtml(snapshot.sidePanel.title)}</h2>
            <div class="side-panel__notes">
              ${snapshot.sidePanel.notes.map((note) => `<p>${escapeHtml(note)}</p>`).join("")}
            </div>
            <div class="side-panel__actions">
              ${snapshot.sidePanel.buttons.map(buttonMarkup).join("")}
            </div>
          </aside>
        `
      : "";

    const inventoryMarkup = snapshot.inventoryOpen
      ? `
          <section class="inventory-panel">
            <div class="inventory-panel__header">
              <h3>Field Log</h3>
              <button class="ui-button ui-button--secondary" data-action="toggle-inventory">Close</button>
            </div>
            <div class="inventory-panel__content">
              ${snapshot.inventoryLines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
            </div>
          </section>
        `
      : "";

    const dialogueMarkup = snapshot.dialogue
      ? `
          <section class="dialogue-panel">
            <p class="dialogue-panel__title">${escapeHtml(snapshot.dialogue.title)}</p>
            ${snapshot.dialogue.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
            <div class="dialogue-panel__actions">
              <button class="ui-button ui-button--primary" data-action="${escapeHtml(snapshot.dialogue.confirmAction)}">
                ${escapeHtml(snapshot.dialogue.confirmLabel)}
              </button>
            </div>
          </section>
        `
      : "";

    const upgradeMarkup = snapshot.upgradePanel
      ? `
          <section class="upgrade-panel">
            <div class="upgrade-panel__header">
              <h3>${escapeHtml(snapshot.upgradePanel.title)}</h3>
              <button class="ui-button ui-button--secondary" data-action="${escapeHtml(snapshot.upgradePanel.closeAction)}">Done</button>
            </div>
            <div class="upgrade-panel__cards">
              ${snapshot.upgradePanel.cards
                .map(
                  (card) => `
                    <article class="upgrade-card ${card.disabled ? "upgrade-card--disabled" : ""}">
                      <div>
                        <p class="upgrade-card__label">${escapeHtml(card.label)}</p>
                        <p class="upgrade-card__desc">${escapeHtml(card.description)}</p>
                        <p class="upgrade-card__meta">Level ${card.level}/${card.maxLevel} · Cost ${card.cost} RP</p>
                      </div>
                      <button
                        class="ui-button ui-button--primary"
                        data-action="upgrade:${escapeHtml(card.key)}"
                        ${card.disabled ? "disabled" : ""}
                      >
                        Upgrade
                      </button>
                    </article>
                  `,
                )
                .join("")}
            </div>
          </section>
        `
      : "";

    const mobileWarningMarkup = snapshot.mobileWarning
      ? `
          <section class="mobile-warning">
            <p>${escapeHtml(snapshot.mobileWarning)}</p>
            <button class="ui-button ui-button--secondary" data-action="dismiss-mobile">Dismiss</button>
          </section>
        `
      : "";

    this.root.innerHTML = `
      <div class="overlay-shell">
        <header class="hud-bar">
          <div class="hud-bar__title">
            <p class="hud-bar__eyebrow">Broken Time Machine</p>
            <h1>${escapeHtml(snapshot.locationLabel)}</h1>
            <p class="hud-bar__objective">${escapeHtml(snapshot.objective)}</p>
          </div>
          <div class="hud-bar__stats">${statsMarkup}</div>
        </header>

        ${snapshot.banner ? `<div class="banner-toast">${escapeHtml(snapshot.banner)}</div>` : ""}

        <section class="mission-panel">
          <p class="mission-panel__title">Current Mess</p>
          <ul>${missionMarkup}</ul>
        </section>

        ${snapshot.prompt ? `<div class="prompt-bar">${escapeHtml(snapshot.prompt)}</div>` : ""}
        ${sidePanelMarkup}
        ${upgradeMarkup}
        ${inventoryMarkup}
        ${dialogueMarkup}
        ${mobileWarningMarkup}
      </div>
    `;
  }
}
