import { vi } from "vitest";
import {
  createInitialState,
  getEligibleEvents,
  applyChoice,
  advanceWeek,
  checkEnding,
} from "../src/engine";
import type { GameState } from "../src/types";

export interface PlayedStep {
  week: number;
  eventId: string;
  choiceId: string;
}

/** Play a list of choice ids through the engine the way the week loop does. */
export function playChoices(choiceIds: string[]): { state: GameState; steps: PlayedStep[] } {
  let state = createInitialState();
  const steps: PlayedStep[] = [];
  for (const choiceId of choiceIds) {
    const event = getEligibleEvents(state)[0];
    if (!event) throw new Error(`no event at week ${state.week} for ${choiceId}`);
    const choice = event.choices.find((c) => c.id === choiceId);
    if (!choice) {
      throw new Error(
        `week ${state.week} ${event.id} has no ${choiceId}; options: ${event.choices.map((c) => c.id).join(", ")}`
      );
    }
    steps.push({ week: state.week, eventId: event.id, choiceId });
    state = applyChoice(state, event, choice);
    if (state.week >= 6) break;
    state = advanceWeek(state);
  }
  return { state, steps };
}

/** Every complete quarter reachable by always taking the first eligible event. */
export function allQuarters(): { choices: string[]; state: GameState; ending: string | undefined }[] {
  const out: { choices: string[]; state: GameState; ending: string | undefined }[] = [];
  const walk = (state: GameState, choices: string[]) => {
    const event = getEligibleEvents(state)[0];
    if (!event) {
      out.push({ choices, state, ending: checkEnding(state)?.id });
      return;
    }
    for (const choice of event.choices) {
      let next = applyChoice(state, event, choice);
      const path = [...choices, choice.id];
      if (next.week >= 6) {
        out.push({ choices: path, state: next, ending: checkEnding(next)?.id });
        continue;
      }
      next = advanceWeek(next);
      walk(next, path);
    }
  };
  walk(createInitialState(), []);
  return out;
}

export async function bootApp(): Promise<HTMLDivElement> {
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import("../src/main.ts");
  return document.querySelector<HTMLDivElement>("#app")!;
}

export function click(el: Element | null | undefined, init: MouseEventInit = {}): void {
  if (!el) throw new Error("click target missing");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, ...init }));
}

export function heading(app: Element): string {
  return (app.querySelector("h2") ?? app.querySelector("h1"))?.textContent?.trim() ?? "";
}

export function weekLabel(app: Element): string {
  return app.querySelector(".week")?.textContent?.trim() ?? "";
}

export function choiceButtons(app: Element): HTMLButtonElement[] {
  return [...app.querySelectorAll<HTMLButtonElement>("button[data-choice]")];
}
