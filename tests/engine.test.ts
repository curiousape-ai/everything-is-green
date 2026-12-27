import { describe, expect, test } from "vitest";
import {
  advanceWeek,
  applyChoice,
  checkEnding,
  createInitialState,
  getEligibleEvents,
} from "../src/engine";
import { endings, events } from "../src/events";
import type { Choice, Event, GameState, ResourceKey } from "../src/types";
import { allQuarters, playChoices } from "./helpers";

const RESOURCES: ResourceKey[] = ["progress", "confidence", "trust", "energy"];

function eventById(id: string): Event {
  const event = events.find((e) => e.id === id);
  if (!event) throw new Error(`missing event ${id}`);
  return event;
}

function choiceById(event: Event, id: string): Choice {
  const choice = event.choices.find((c) => c.id === id);
  if (!choice) throw new Error(`missing choice ${id}`);
  return choice;
}

function withResources(values: Partial<Record<ResourceKey, number>>): GameState {
  const state = createInitialState();
  Object.assign(state.resources, values);
  return state;
}

describe("createInitialState", () => {
  test("starts in week one with the opening scores and no history", () => {
    expect(createInitialState()).toEqual({
      week: 1,
      resources: { progress: 40, confidence: 50, trust: 50, energy: 70 },
      flags: {},
      relationships: { engineer: 0, dependencyLead: 0, manager: 0 },
      promises: [],
      history: [],
    });
  });

  test("returns a fresh object each time", () => {
    const a = createInitialState();
    const b = createInitialState();
    a.resources.trust = 1;
    a.history.push({ week: 1, eventId: "x", choiceId: "y", summary: "z" });
    expect(b.resources.trust).toBe(50);
    expect(b.history).toEqual([]);
  });
});

describe("getEligibleEvents", () => {
  test("week one offers the late dependency", () => {
    expect(getEligibleEvents(createInitialState()).map((e) => e.id)).toEqual(["dependency-late"]);
  });

  test("week two offers the original date", () => {
    const state = advanceWeek(createInitialState());
    expect(getEligibleEvents(state).map((e) => e.id)).toEqual(["sponsor-promise"]);
  });

  test("week three depends on the week one choice", () => {
    const early = playChoices(["report-early", "propose-smaller"]);
    const quiet = playChoices(["keep-green", "propose-smaller"]);
    expect(getEligibleEvents(early.state).map((e) => e.id)).toEqual(["status-monday"]);
    expect(getEligibleEvents(quiet.state).map((e) => e.id)).toEqual(["quiet-fix-surfaces"]);
  });

  test("week six review follows the restructure choice, with the review pack as fallback", () => {
    const kept = playChoices(["report-early", "propose-smaller", "show-comments", "protect-engineer", "finish-work"]);
    const trail = playChoices(["keep-green", "propose-smaller", "hold-date", "document-and-wait", "finish-work"]);
    const neutral = playChoices(["report-early", "propose-smaller", "show-comments", "neutral-note", "finish-work"]);
    expect(getEligibleEvents(kept.state).map((e) => e.id)).toEqual([
      "review-with-engineer",
      "review-pack",
    ]);
    expect(getEligibleEvents(trail.state).map((e) => e.id)).toEqual([
      "review-with-trail",
      "review-pack",
    ]);
    expect(getEligibleEvents(neutral.state).map((e) => e.id)).toEqual(["review-pack"]);
  });

  test("an event already in history is not offered again (notSeen)", () => {
    const state = createInitialState();
    state.history.push({ week: 1, eventId: "dependency-late", choiceId: "report-early", summary: "" });
    expect(getEligibleEvents(state)).toEqual([]);
  });

  test("week bounds are inclusive", () => {
    const state = createInitialState();
    state.week = 0;
    expect(getEligibleEvents(state)).toEqual([]);
    state.week = 7;
    expect(getEligibleEvents(state)).toEqual([]);
  });

  test("promise conditions need the promise, and respect fulfilled when asked", () => {
    const quiet = eventById("quiet-fix-surfaces");
    const state = createInitialState();
    state.week = 3;
    expect(getEligibleEvents(state).map((e) => e.id)).not.toContain(quiet.id);
    state.promises.push({ id: "quiet-fix", description: "", madeOnWeek: 1 });
    expect(getEligibleEvents(state).map((e) => e.id)).toContain(quiet.id);
    state.promises[0].fulfilled = true;
    // The authored condition does not ask about fulfilment, so it still matches.
    expect(getEligibleEvents(state).map((e) => e.id)).toContain(quiet.id);
  });

  test("relationship conditions treat unknown people as zero", () => {
    const state = createInitialState();
    const probe: Event = {
      id: "probe",
      title: "",
      text: "",
      conditions: [{ type: "relationship", characterId: "nobody", min: 1 }],
      choices: [],
    };
    events.push(probe);
    try {
      expect(getEligibleEvents(state).map((e) => e.id)).not.toContain("probe");
      state.relationships.nobody = 1;
      expect(getEligibleEvents(state).map((e) => e.id)).toContain("probe");
    } finally {
      events.splice(events.indexOf(probe), 1);
    }
  });
});

describe("applyChoice", () => {
  const dependency = eventById("dependency-late");

  test("does not mutate the state it is given", () => {
    const state = createInitialState();
    const before = structuredClone(state);
    applyChoice(state, dependency, choiceById(dependency, "keep-green"));
    expect(state).toEqual(before);
  });

  test("applies resource effects and records history", () => {
    const next = applyChoice(createInitialState(), dependency, choiceById(dependency, "report-early"));
    expect(next.resources).toEqual({ progress: 35, confidence: 40, trust: 55, energy: 70 });
    expect(next.relationships.dependencyLead).toBe(15);
    expect(next.flags.helpedDependency).toBe(true);
    expect(next.history).toEqual([
      {
        week: 1,
        eventId: "dependency-late",
        choiceId: "report-early",
        summary: choiceById(dependency, "report-early").outcomeText,
      },
    ]);
  });

  test("adds a promise stamped with the current week", () => {
    const next = applyChoice(createInitialState(), dependency, choiceById(dependency, "keep-green"));
    expect(next.promises).toEqual([
      {
        id: "quiet-fix",
        description: "Promised to resolve the dependency without escalating",
        madeOnWeek: 1,
      },
    ]);
  });

  test("history falls back to the choice text when there is no outcome text", () => {
    const choice: Choice = { id: "plain", text: "Plain choice." };
    const next = applyChoice(createInitialState(), dependency, choice);
    expect(next.history[0].summary).toBe("Plain choice.");
  });

  test("clamps resources to 0..100", () => {
    const high = withResources({ confidence: 95 });
    const pack = eventById("review-pack");
    expect(applyChoice(high, pack, choiceById(pack, "file-green")).resources.confidence).toBe(100);

    const low = withResources({ energy: 5 });
    const friday = eventById("friday-demo-pressure");
    expect(applyChoice(low, friday, choiceById(friday, "do-all-three")).resources.energy).toBe(0);
  });

  test("applies flag effects and relationship effects, starting unknown people at zero", () => {
    const choice: Choice = {
      id: "mixed",
      text: "Mixed",
      effects: [
        { type: "flag", key: "seen", value: 3 },
        { type: "relationship", characterId: "sponsor", delta: -4 },
        { type: "relationship", characterId: "engineer", delta: 2 },
      ],
      sets: { extra: "yes" },
      relationshipDeltas: { manager: 1 },
    };
    const next = applyChoice(createInitialState(), dependency, choice);
    expect(next.flags).toEqual({ seen: 3, extra: "yes" });
    expect(next.relationships).toEqual({ engineer: 2, dependencyLead: 0, manager: 1, sponsor: -4 });
  });

  test("a choice with no effects still records the decision", () => {
    const next = applyChoice(createInitialState(), dependency, { id: "noop", text: "Nothing" });
    expect(next.resources).toEqual(createInitialState().resources);
    expect(next.history).toHaveLength(1);
  });
});

describe("advanceWeek", () => {
  test("moves forward one week without mutating or touching anything else", () => {
    const state = createInitialState();
    const next = advanceWeek(state);
    expect(state.week).toBe(1);
    expect(next).toEqual({ ...state, week: 2 });
  });
});

describe("checkEnding", () => {
  test.each([
    [{ confidence: 70 }, "board-noticed"],
    [{ confidence: 100 }, "board-noticed"],
    [{ confidence: 69, progress: 60, trust: 40 }, "useful-release"],
    [{ confidence: 50, progress: 60, trust: 40 }, "useful-release"],
    [{ confidence: 69, progress: 59, trust: 90 }, "still-green"],
    [{ confidence: 69, progress: 90, trust: 39 }, "still-green"],
    [{ confidence: 50, progress: 10, trust: 10 }, "still-green"],
    // useful-release is checked before honest-account, so low confidence with real progress still counts as useful.
    [{ confidence: 49, progress: 90, trust: 90 }, "useful-release"],
    [{ confidence: 49, progress: 59, trust: 90 }, "honest-account"],
    [{ confidence: 0 }, "honest-account"],
  ])("%o ends as %s", (resources, ending) => {
    expect(checkEnding(withResources(resources))?.id).toBe(ending);
  });

  test("every ending is reachable and every finished quarter gets one", () => {
    const quarters = allQuarters();
    expect(quarters).toHaveLength(224);
    const seen = new Set(quarters.map((q) => q.ending));
    expect([...seen].sort()).toEqual(endings.map((e) => e.id).sort());
    for (const q of quarters) {
      expect(q.choices).toHaveLength(6);
      expect(q.ending).toBeDefined();
      for (const key of RESOURCES) {
        expect(q.state.resources[key]).toBeGreaterThanOrEqual(0);
        expect(q.state.resources[key]).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe("authored ending paths", () => {
  test.each([
    ["useful-release", ["report-early", "propose-smaller", "show-comments", "protect-engineer", "finish-work", "show-the-change"]],
    ["board-noticed", ["report-early", "promise-original", "show-comments", "protect-engineer", "do-all-three", "show-and-own"]],
    ["still-green", ["keep-green", "propose-smaller", "hold-date", "document-and-wait", "negotiate-meeting", "leave-appendix"]],
    ["honest-account", ["report-early", "propose-smaller", "show-comments", "neutral-note", "negotiate-meeting", "hold-pack"]],
    ["still-green", ["keep-green", "propose-smaller", "hold-date", "neutral-note", "finish-work", "file-green"]],
  ])("reaches %s", (ending, choices) => {
    const { state, steps } = playChoices(choices);
    expect(steps.map((s) => s.week)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(checkEnding(state)?.id).toBe(ending);
  });

  test("the useful path keeps progress and trust up while the slide stays under 70", () => {
    const { state } = playChoices([
      "report-early",
      "propose-smaller",
      "show-comments",
      "protect-engineer",
      "finish-work",
      "show-the-change",
    ]);
    expect(state.resources).toEqual({ progress: 72, confidence: 23, trust: 78, energy: 65 });
  });
});
