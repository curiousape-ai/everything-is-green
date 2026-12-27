import { describe, expect, test } from "vitest";
import { endings, events } from "../src/events";
import { JOB_LABELS, PEOPLE, personName, relationshipLine, signedChange } from "../src/desk";

const eventIds = events.map((e) => e.id);

describe("event data", () => {
  test("event ids and choice ids are unique", () => {
    expect(new Set(eventIds).size).toBe(eventIds.length);
    const choiceIds = events.flatMap((e) => e.choices.map((c) => c.id));
    expect(new Set(choiceIds).size).toBe(choiceIds.length);
  });

  test("every event offers at least one choice with text", () => {
    for (const event of events) {
      expect(event.choices.length, event.id).toBeGreaterThan(0);
      for (const choice of event.choices) expect(choice.text.trim(), choice.id).not.toBe("");
    }
  });

  test("every event is pinned to one week of the quarter", () => {
    for (const event of events) {
      const week = event.conditions?.find((c) => c.type === "week");
      expect(week, event.id).toBeDefined();
      if (week?.type === "week") {
        expect(week.min).toBe(week.max);
        expect(week.min).toBeGreaterThanOrEqual(1);
        expect(week.max).toBeLessThanOrEqual(6);
      }
    }
  });

  test("conditions only refer to events, promises and flags that exist", () => {
    const promises = new Set(events.flatMap((e) => e.choices.flatMap((c) => (c.addsPromise ? [c.addsPromise.id] : []))));
    const flags = new Set(
      events.flatMap((e) =>
        e.choices.flatMap((c) => [
          ...Object.keys(c.sets ?? {}),
          ...(c.effects ?? []).flatMap((f) => (f.type === "flag" ? [f.key] : [])),
        ])
      )
    );
    for (const event of events) {
      for (const cond of event.conditions ?? []) {
        if (cond.type === "notSeen") expect(eventIds, event.id).toContain(cond.eventId);
        if (cond.type === "promise") expect([...promises], event.id).toContain(cond.id);
        if (cond.type === "flag") expect([...flags], event.id).toContain(cond.key);
      }
    }
  });

  test("kept Friday demands are always among that event's slots", () => {
    for (const event of events) {
      for (const choice of event.choices) {
        for (const kept of choice.keeps ?? []) expect(event.slots, `${event.id}:${choice.id}`).toContain(kept);
      }
    }
  });

  test("relationship changes only name people shown on the desk", () => {
    const people = new Set<string>(PEOPLE.map((p) => p.id));
    for (const event of events) {
      for (const choice of event.choices) {
        for (const id of Object.keys(choice.relationshipDeltas ?? {})) expect(people).toContain(id);
        for (const effect of choice.effects ?? []) {
          if (effect.type === "relationship") expect(people).toContain(effect.characterId);
        }
      }
    }
  });

  test("authored copy carries no raw HTML", () => {
    const copy = [
      ...events.flatMap((e) => [e.title, e.text, ...(e.slots ?? []), ...e.choices.flatMap((c) => [c.text, c.outcomeText ?? ""])]),
      ...endings.flatMap((e) => [e.title, e.text, e.shareCard.headline, ...e.shareCard.lines]),
    ];
    for (const text of copy) expect(text).not.toMatch(/[<>]/);
  });
});

describe("endings", () => {
  test("there are four endings with unique ids and share cards", () => {
    expect(endings).toHaveLength(4);
    expect(new Set(endings.map((e) => e.id)).size).toBe(4);
    for (const ending of endings) {
      expect(ending.conditions.length).toBeGreaterThan(0);
      expect(ending.shareCard.lines.length).toBeGreaterThan(0);
    }
  });

  test("the last ending is the catch-all fallback used by the review", () => {
    expect(endings[endings.length - 1].id).toBe("honest-account");
  });
});

describe("desk labels", () => {
  test("resource labels describe the job", () => {
    expect(JOB_LABELS).toEqual({
      progress: "the work on the desk",
      confidence: "how green the slide looks",
      trust: "whether people answer",
      energy: "how late it is",
    });
  });

  test("person names fall back to the id", () => {
    expect(personName("engineer")).toBe("the engineer");
    expect(personName("sponsor")).toBe("sponsor");
  });

  test("changes use a plus for gains and a minus sign for losses", () => {
    expect(signedChange(15)).toBe("+15");
    expect(signedChange(-5)).toBe("\u22125");
    // Zero is never shown: unchanged scores are filtered out before formatting.
    expect(signedChange(0)).toBe("\u22120");
    expect(relationshipLine("dependencyLead", 15)).toBe("the dependency lead +15");
    expect(relationshipLine("manager", -3)).toBe("the manager \u22123");
  });
});
