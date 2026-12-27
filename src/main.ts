import "./style.css";
import {
  createInitialState,
  getEligibleEvents,
  applyChoice,
  checkEnding,
  advanceWeek,
} from "./engine";
import { endings } from "./events";
import { JOB_LABELS, PEOPLE, relationshipLine, signedChange } from "./desk";
import type { GameState, Event, Choice, Ending, ResourceKey } from "./types";

const RESOURCE_ORDER: ResourceKey[] = ["progress", "confidence", "trust", "energy"];

const app = document.querySelector<HTMLDivElement>("#app")!;

let state: GameState = createInitialState();
let currentEvent: Event | null = null;

interface PendingOutcome {
  summary: string;
  deltas: { key: ResourceKey; before: number; after: number }[];
  people: { id: string; delta: number }[];
  endsRun: boolean;
  slots?: string[];
  keeps?: string[];
  afterHours?: boolean;
}

let pending: PendingOutcome | null = null;
let lastReview: { title: string; green: number } | null = null;

/**
 * A double-click or double-tap lands its second click on whatever the re-render
 * put under the pointer, which could pick a choice or skip the consequence
 * screen. Browsers mark that second click with detail 2 or more. Keyboard and
 * assistive-technology activations have detail 0.
 */
function isRepeatClick(event: object): boolean {
  const detail = (event as { detail?: unknown }).detail;
  return typeof detail === "number" && detail > 1;
}

/** Move keyboard focus to the new screen's heading so it is announced and not lost to the page. */
function focusScreen() {
  const heading = app.querySelector<HTMLElement>("h1, h2");
  if (!heading) return;
  heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
}

function resourceDeltas(
  before: Record<ResourceKey, number>,
  after: Record<ResourceKey, number>
) {
  return RESOURCE_ORDER.filter((key) => before[key] !== after[key]).map((key) => ({
    key,
    before: before[key],
    after: after[key],
  }));
}

function resourceBand(key: ResourceKey, value: number): "green" | "held" | "slipped" {
  if (key === "confidence") {
    if (value >= 70) return "green";
    if (value >= 50) return "held";
    return "slipped";
  }
  if (value >= 60) return "green";
  if (value >= 40) return "held";
  return "slipped";
}

function resourceStrip(resources: Record<ResourceKey, number>): string {
  return RESOURCE_ORDER.map(
    (key) =>
      `<span class="resource ${resourceBand(key, resources[key])}">${JOB_LABELS[key]} ${resources[key]}</span>`
  ).join("");
}

function peopleRow(relationships: Record<string, number>): string {
  const items = PEOPLE.map(
    (person) =>
      `<li class="person" data-person="${person.id}">${person.name} <span>${relationships[person.id] ?? 0}</span></li>`
  ).join("");
  return `<ul class="people">${items}</ul>`;
}

function peopleDeltaList(people: { id: string; delta: number }[]): string {
  if (!people.length) return "";
  const items = people
    .map((person) => `<li>${relationshipLine(person.id, person.delta)}</li>`)
    .join("");
  return `<ul class="people-delta">${items}</ul>`;
}

function relationshipDeltas(
  before: Record<string, number>,
  after: Record<string, number>
) {
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...ids]
    .filter((id) => (before[id] ?? 0) !== (after[id] ?? 0))
    .map((id) => ({ id, delta: (after[id] ?? 0) - (before[id] ?? 0) }));
}

function slotList(slots: string[], keeps?: string[], afterHours?: boolean): string {
  const items = slots
    .map((slot) => {
      if (!keeps) return `<li>${slot}</li>`;
      const kept = keeps.includes(slot);
      const cls = kept ? (afterHours ? "kept after-hours" : "kept") : "dropped";
      const label = kept ? (afterHours ? "After hours" : "Done") : "Waits";
      return `<li class="${cls}">${slot}<span class="slot-state">${label}</span></li>`;
    })
    .join("");
  return `<ul class="slots">${items}</ul>`;
}

function finishQuarter() {
  const ending = checkEnding(state) ?? endings[endings.length - 1];
  lastReview = { title: ending.title, green: state.resources.confidence };
  renderEnding(ending);
}

function renderTitle() {
  app.innerHTML = `
    <div class="desktop title-screen">
      <p class="share-kicker">Quarterly review</p>
      <h1>Everything Is Green</h1>
      <p>Keep the dashboard green until the next review.</p>
      ${
        lastReview
          ? `<p class="last-quarter">Last quarter: ${lastReview.title}. You stayed ${lastReview.green}% green.</p>`
          : ""
      }
      <div class="choices">
        <button type="button" id="start">${lastReview ? "Try another approach" : "Start the quarter"}</button>
      </div>
    </div>
  `;
  document.getElementById("start")?.addEventListener("click", (event) => {
    if (isRepeatClick(event)) return;
    startQuarter();
  });
  focusScreen();
}

function startQuarter() {
  pending = null;
  currentEvent = null;
  state = createInitialState();
  render();
}

function render() {
  if (state.week > 6) {
    finishQuarter();
    return;
  }

  const eligible = getEligibleEvents(state);
  currentEvent = eligible.length > 0 ? eligible[0] : null;

  if (!currentEvent) {
    if (state.week >= 6) {
      finishQuarter();
      return;
    }
    state = advanceWeek(state);
    render();
    return;
  }

  app.innerHTML = `
    <div class="desktop">
      <header>
        <div class="week">Week ${state.week}</div>
        <div class="resources">${resourceStrip(state.resources)}</div>
        ${peopleRow(state.relationships)}
      </header>
      <main>
        <h2>${currentEvent.title}</h2>
        <p>${currentEvent.text}</p>
        ${currentEvent.slots?.length ? slotList(currentEvent.slots) : ""}
        <div class="choices">
          ${currentEvent.choices
            .map(
              (c, i) =>
                `<button type="button" data-choice="${i}">${c.text}</button>`
            )
            .join("")}
        </div>
      </main>
    </div>
  `;

  app.querySelectorAll("button[data-choice]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      if (isRepeatClick(event)) return;
      const idx = Number((btn as HTMLElement).dataset.choice);
      const choice = currentEvent?.choices[idx];
      if (!choice) return;
      handleChoice(choice);
    });
  });
  focusScreen();
}

function handleChoice(choice: Choice) {
  if (!currentEvent) return;
  const before = { ...state.resources };
  const beforePeople = { ...state.relationships };
  state = applyChoice(state, currentEvent, choice);
  pending = {
    summary: choice.outcomeText ?? choice.text,
    deltas: resourceDeltas(before, state.resources),
    people: relationshipDeltas(beforePeople, state.relationships),
    endsRun: Boolean(choice.endsRun) || state.week >= 6,
    slots: currentEvent.slots,
    keeps: choice.keeps,
    afterHours: choice.afterHours,
  };
  renderOutcome();
}

function renderOutcome() {
  if (!pending) return;
  const continueLabel = pending.endsRun ? "See the review" : "Next week";
  const deltaLines = pending.deltas
    .map(
      (d) =>
        `<li>${JOB_LABELS[d.key]} ${signedChange(d.after - d.before)} → ${d.after}</li>`
    )
    .join("");

  app.innerHTML = `
    <div class="desktop outcome">
      <header>
        <div class="week">Week ${state.week}</div>
        <div class="resources">${resourceStrip(state.resources)}</div>
        ${peopleRow(state.relationships)}
      </header>
      <main>
        <h2>After that</h2>
        <p>${pending.summary}</p>
        ${peopleDeltaList(pending.people)}
        ${
          pending.slots?.length
            ? slotList(pending.slots, pending.keeps, pending.afterHours)
            : ""
        }
        ${deltaLines ? `<ul class="deltas">${deltaLines}</ul>` : ""}
        <div class="choices">
          <button type="button" id="continue">${continueLabel}</button>
        </div>
      </main>
    </div>
  `;

  document.getElementById("continue")?.addEventListener("click", (event) => {
    if (isRepeatClick(event)) return;
    continueAfterOutcome();
  });
  focusScreen();
}

function continueAfterOutcome() {
  if (!pending) return;
  const shouldEnd = pending.endsRun;
  pending = null;
  if (shouldEnd) {
    finishQuarter();
    return;
  }
  state = advanceWeek(state);
  render();
}

function customerLine(progress: number): string {
  return progress >= 60 ? "A customer was helped." : "Customer outcome: not on the slide.";
}

function renderEnding(ending: Ending) {
  const last = state.history[state.history.length - 1];
  const green = state.resources.confidence;
  app.innerHTML = `
    <div class="desktop ending">
      <h1>${ending.title}</h1>
      <p>${ending.text}</p>
      <div class="share-card ${ending.id}">
        <p class="share-kicker">Quarterly review</p>
        <p class="share-green">${green}<span>%</span></p>
        <p class="share-caption">How green you stayed</p>
        <h3>${ending.shareCard.headline}</h3>
        <ul>
          ${ending.shareCard.lines.map((l) => `<li>${l}</li>`).join("")}
        </ul>
        <p class="share-customer">${customerLine(state.resources.progress)}</p>
        ${last ? `<p class="decision">Decision that mattered: ${last.summary}</p>` : ""}
      </div>
      <button type="button" id="restart">See the title</button>
    </div>
  `;
  document.getElementById("restart")?.addEventListener("click", (event) => {
    if (isRepeatClick(event)) return;
    pending = null;
    renderTitle();
  });
  focusScreen();
}

renderTitle();
