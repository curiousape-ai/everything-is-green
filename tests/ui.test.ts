import { beforeEach, describe, expect, test, vi } from "vitest";
import { bootApp, choiceButtons, click, heading, weekLabel } from "./helpers";

let app: HTMLDivElement;

beforeEach(async () => {
  app = await bootApp();
});

function start(): void {
  click(document.getElementById("start"));
}

function choose(index = 0): void {
  const buttons = choiceButtons(app);
  if (!buttons[index]) throw new Error(`no choice ${index} on ${heading(app)}`);
  click(buttons[index]);
}

function next(): void {
  click(document.getElementById("continue"));
}

/** Choose by visible button text. */
function chooseText(text: string): void {
  const button = choiceButtons(app).find((b) => b.textContent?.trim() === text);
  if (!button) {
    throw new Error(`no choice "${text}" on ${heading(app)}: ${choiceButtons(app).map((b) => b.textContent).join(" | ")}`);
  }
  click(button);
}

function playTextPath(texts: string[]): void {
  start();
  for (const text of texts) {
    chooseText(text);
    next();
  }
}

const USEFUL = [
  "Report it early and help them unblock.",
  "Propose a smaller useful launch instead.",
  "Send the slide with the comments visible.",
  "Argue to keep your engineer.",
  "Finish the customer change.",
  "Let them show the working change.",
];

describe("title screen", () => {
  test("opens on the title with one start button", () => {
    expect(app.querySelector("h1")?.textContent).toBe("Everything Is Green");
    expect(app.querySelector(".last-quarter")).toBeNull();
    const buttons = [...app.querySelectorAll("button")];
    expect(buttons).toHaveLength(1);
    expect(buttons[0].id).toBe("start");
    expect(buttons[0].textContent).toBe("Start the quarter");
  });

  test("start opens week one with four scores, three people and two choices", () => {
    start();
    expect(weekLabel(app)).toBe("Week 1");
    expect(heading(app)).toBe("The dependency is late");
    const scores = [...app.querySelectorAll(".resource")].map((el) => el.textContent);
    expect(scores).toEqual([
      "the work on the desk 40",
      "how green the slide looks 50",
      "whether people answer 50",
      "how late it is 70",
    ]);
    expect([...app.querySelectorAll(".person")].map((el) => el.getAttribute("data-person"))).toEqual([
      "engineer",
      "dependencyLead",
      "manager",
    ]);
    expect(choiceButtons(app).map((b) => b.textContent)).toEqual([
      "Report it early and help them unblock.",
      "Keep the project green and quietly fix it.",
    ]);
  });
});

describe("consequence screen", () => {
  test("shows the outcome, the people change and signed score changes before the next week", () => {
    start();
    chooseText("Report it early and help them unblock.");
    expect(heading(app)).toBe("After that");
    expect(weekLabel(app)).toBe("Week 1");
    expect(app.querySelector("main p")?.textContent).toBe(
      "You flag the slip and spend time helping. The project moves slower this week. Their lead owes you one."
    );
    expect([...app.querySelectorAll(".people-delta li")].map((el) => el.textContent)).toEqual([
      "the dependency lead +15",
    ]);
    expect(app.querySelector('[data-person="dependencyLead"] span')?.textContent).toBe("15");
    expect([...app.querySelectorAll(".deltas li")].map((el) => el.textContent)).toEqual([
      "the work on the desk \u22125 \u2192 35",
      "how green the slide looks \u221210 \u2192 40",
      "whether people answer +5 \u2192 55",
    ]);
    expect(document.getElementById("continue")?.textContent).toBe("Next week");
    next();
    expect(weekLabel(app)).toBe("Week 2");
    expect(heading(app)).toBe("The original date");
  });

  test("week five lists the three demands and marks which were kept", () => {
    start();
    for (let i = 0; i < 4; i++) {
      choose(0);
      next();
    }
    expect(weekLabel(app)).toBe("Week 5");
    expect([...app.querySelectorAll(".slots li")].map((el) => el.textContent)).toEqual([
      "The customer change",
      "The board slide",
      "The mandatory meeting",
    ]);
    chooseText("Spend the evening doing all three.");
    const slots = [...app.querySelectorAll(".slots li")];
    expect(slots.map((el) => el.className)).toEqual([
      "kept after-hours",
      "kept after-hours",
      "kept after-hours",
    ]);
    expect(slots.map((el) => el.querySelector(".slot-state")?.textContent)).toEqual([
      "After hours",
      "After hours",
      "After hours",
    ]);
  });

  test("week six outcome leads to the review", () => {
    playTextPath(USEFUL.slice(0, 5));
    expect(weekLabel(app)).toBe("Week 6");
    chooseText(USEFUL[5]);
    expect(document.getElementById("continue")?.textContent).toBe("See the review");
    next();
    expect(app.querySelector(".ending")).not.toBeNull();
  });
});

describe("review slide", () => {
  test("the useful path ends on 'Something actually improved'", () => {
    playTextPath(USEFUL);
    expect(app.querySelector("h1")?.textContent).toBe("Something actually improved");
    expect(app.querySelector(".share-card")?.classList.contains("useful-release")).toBe(true);
    expect(app.querySelector(".share-green")?.textContent).toBe("23%");
    expect(app.querySelector(".share-customer")?.textContent).toBe("A customer was helped.");
    expect(app.querySelector(".decision")?.textContent).toBe(
      "Decision that mattered: The change is shown in the meeting. The executive asks for the one-page version."
    );
  });

  test.each([
    [
      "The board noticed",
      "board-noticed",
      [
        "Report it early and help them unblock.",
        "Promise the original date.",
        "Send the slide with the comments visible.",
        "Argue to keep your engineer.",
        "Spend the evening doing all three.",
        "Show the change and take the question.",
      ],
    ],
    [
      "Still green",
      "still-green",
      [
        "Keep the project green and quietly fix it.",
        "Propose a smaller useful launch instead.",
        "Stand by the green date.",
        "Document the current decision trail and wait.",
        "Negotiate the mandatory meeting.",
        "Leave the trail in the appendix.",
      ],
    ],
    [
      "Failed delivery, honest account",
      "honest-account",
      [
        "Report it early and help them unblock.",
        "Propose a smaller useful launch instead.",
        "Send the slide with the comments visible.",
        "Send a neutral note and wait.",
        "Negotiate the mandatory meeting.",
        "Hold the pack and write the decision.",
      ],
    ],
  ])("reaches %s", (title, id, path) => {
    playTextPath(path);
    expect(app.querySelector("h1")?.textContent).toBe(title);
    expect(app.querySelector(".share-card")?.classList.contains(id)).toBe(true);
  });

  test("a customer line says when the customer outcome is not on the slide", () => {
    playTextPath([
      "Report it early and help them unblock.",
      "Propose a smaller useful launch instead.",
      "Send the slide with the comments visible.",
      "Send a neutral note and wait.",
      "Negotiate the mandatory meeting.",
      "Hold the pack and write the decision.",
    ]);
    expect(app.querySelector(".share-customer")?.textContent).toBe("Customer outcome: not on the slide.");
  });

  test("returning to the title remembers the last quarter and offers another approach", () => {
    playTextPath(USEFUL);
    click(document.getElementById("restart"));
    expect(app.querySelector("h1")?.textContent).toBe("Everything Is Green");
    expect(app.querySelector(".last-quarter")?.textContent).toBe(
      "Last quarter: Something actually improved. You stayed 23% green."
    );
    expect(document.getElementById("start")?.textContent).toBe("Try another approach");
  });

  test("a new quarter starts from the opening scores", () => {
    playTextPath(USEFUL);
    click(document.getElementById("restart"));
    start();
    expect(weekLabel(app)).toBe("Week 1");
    expect([...app.querySelectorAll(".resource")].map((el) => el.textContent?.trim().split(" ").pop())).toEqual([
      "40",
      "50",
      "50",
      "70",
    ]);
    expect(app.querySelector('[data-person="dependencyLead"] span')?.textContent).toBe("0");
  });
});

describe("DOM integrity", () => {
  test("every screen has exactly one top heading and ids are unique", () => {
    const check = () => {
      const ids = [...app.querySelectorAll("[id]")].map((el) => el.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(app.querySelectorAll("main")).toHaveLength(1);
      expect(app.querySelectorAll("h1")).toHaveLength(1);
      expect(app.querySelector("main h1")).toBe(document.activeElement);
      if (weekLabel(app)) {
        const descriptionId = document.activeElement?.getAttribute("aria-describedby");
        expect(document.getElementById(descriptionId ?? "")?.textContent).toBe(weekLabel(app));
      }
      for (const button of app.querySelectorAll("button")) {
        expect(button.textContent?.trim()).not.toBe("");
      }
    };
    check();
    start();
    for (let i = 0; i < 6; i++) {
      check();
      choose(0);
      check();
      next();
    }
    check();
    expect(app.querySelector(".ending")).not.toBeNull();
  });

  test("choices are native buttons so keyboard and assistive tech can use them", () => {
    start();
    for (const button of app.querySelectorAll("button")) {
      expect(button.tagName).toBe("BUTTON");
    }
  });
});

describe("double-click and double-tap", () => {
  test("the second click of a double-click on a choice does not press Continue", () => {
    start();
    choose(0);
    next();
    expect(weekLabel(app)).toBe("Week 2");
    choose(0);
    // The re-render puts Continue under the pointer, so the second click lands on it.
    click(document.getElementById("continue"), { detail: 2 });
    expect(heading(app)).toBe("After that");
    expect(weekLabel(app)).toBe("Week 2");
    next();
    expect(weekLabel(app)).toBe("Week 3");
  });

  test("the second click of a double-click on Continue does not pick a choice", () => {
    start();
    choose(0);
    next();
    // Week two's second choice is now under the pointer.
    click(choiceButtons(app)[1], { detail: 2 });
    expect(heading(app)).toBe("The original date");
    expect(weekLabel(app)).toBe("Week 2");
    expect(choiceButtons(app)).toHaveLength(2);
  });

  test("a repeated click on Start or on the title button is ignored", () => {
    click(document.getElementById("start"), { detail: 2 });
    expect(app.querySelector("h1")?.textContent).toBe("Everything Is Green");
    playTextPath(USEFUL);
    click(document.getElementById("restart"), { detail: 3 });
    expect(app.querySelector(".ending")).not.toBeNull();
    click(document.getElementById("restart"));
    expect(app.querySelector("h1")?.textContent).toBe("Everything Is Green");
  });

  test("keyboard activation (detail 0) still works on every screen", () => {
    click(document.getElementById("start"), { detail: 0 });
    expect(weekLabel(app)).toBe("Week 1");
    click(choiceButtons(app)[0], { detail: 0 });
    expect(heading(app)).toBe("After that");
    click(document.getElementById("continue"), { detail: 0 });
    expect(weekLabel(app)).toBe("Week 2");
  });

  test("continuing with nothing pending does not skip a week", async () => {
    start();
    choose(0);
    next();
    expect(weekLabel(app)).toBe("Week 2");
  });
});

describe("focus management", () => {
  test("each screen moves focus to its heading", () => {
    const focused = () => document.activeElement;
    expect(focused()?.tagName).toBe("H1");
    expect(focused()?.getAttribute("tabindex")).toBe("-1");
    start();
    expect(focused()?.tagName).toBe("H1");
    expect(focused()?.textContent).toBe("The dependency is late");
    choose(0);
    expect(focused()?.textContent).toBe("After that");
    next();
    expect(focused()?.textContent).toBe("The original date");
  });

  test("a new screen returns the viewport to the top of the desk", () => {
    const scrollTo = vi.spyOn(window, "scrollTo");
    try {
      start();
      scrollTo.mockClear();
      choose(0);
      expect(scrollTo).toHaveBeenCalledWith(0, 0);
    } finally {
      scrollTo.mockRestore();
    }
  });

  test("the review and the title take focus too", () => {
    playTextPath(USEFUL);
    expect(document.activeElement?.textContent).toBe("Something actually improved");
    click(document.getElementById("restart"));
    expect(document.activeElement?.textContent).toBe("Everything Is Green");
  });

  test("buttons declare type=button", () => {
    start();
    for (const button of app.querySelectorAll("button")) {
      expect(button.getAttribute("type")).toBe("button");
    }
  });
});

describe("screen transitions", () => {
  test("a late activation of an old choice cannot overwrite the consequence or pick next week's choice", () => {
    start();
    const [, oldChoice] = choiceButtons(app);
    choose(0);
    click(oldChoice, { detail: 0 });
    expect(app.querySelector(".people-delta")?.textContent).toBe("the dependency lead +15");
    next();
    click(oldChoice, { detail: 0 });
    expect(heading(app)).toBe("The original date");
  });

  test("an old Continue button cannot dismiss a later consequence", () => {
    start();
    choose(0);
    const oldContinue = document.getElementById("continue");
    next();
    choose(0);
    click(oldContinue, { detail: 0 });
    expect(heading(app)).toBe("After that");
    expect(weekLabel(app)).toBe("Week 2");
  });
});
