import { describe, expect, it } from "vite-plus/test";

import {
  classifyInboxThread,
  groupInboxThreads,
  needsUserResponse,
  resolveCollapsedInboxKeys,
  shouldKeepEmptyProjectFolder,
} from "./inbox.logic";

function makeThread(
  overrides: Partial<Parameters<typeof classifyInboxThread>[0]> = {},
): Parameters<typeof classifyInboxThread>[0] {
  return {
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    runtime: null,
    blockedOnThreadWait: false,
    connectionPhase: "connected",
    remoteWorking: false,
    latestRun: null,
    lastVisitedAt: "2027-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("shouldKeepEmptyProjectFolder", () => {
  it("hides all empty folders when hideEmptyProjects is enabled", () => {
    expect(
      shouldKeepEmptyProjectFolder({
        hideEmptyProjects: true,
        hasScopedProjects: false,
        archived: false,
      }),
    ).toBe(false);
    expect(
      shouldKeepEmptyProjectFolder({
        hideEmptyProjects: true,
        hasScopedProjects: true,
        archived: false,
      }),
    ).toBe(false);
    expect(
      shouldKeepEmptyProjectFolder({
        hideEmptyProjects: true,
        hasScopedProjects: true,
        archived: true,
      }),
    ).toBe(false);
  });

  it("keeps non-archived empty folders when hideEmptyProjects is disabled", () => {
    expect(
      shouldKeepEmptyProjectFolder({
        hideEmptyProjects: false,
        hasScopedProjects: false,
        archived: false,
      }),
    ).toBe(true);
    expect(
      shouldKeepEmptyProjectFolder({
        hideEmptyProjects: false,
        hasScopedProjects: false,
        archived: true,
      }),
    ).toBe(false);
    expect(
      shouldKeepEmptyProjectFolder({
        hideEmptyProjects: false,
        hasScopedProjects: true,
        archived: true,
      }),
    ).toBe(true);
  });
});

describe("needsUserResponse", () => {
  it("returns true for approvals, user input, or pending subagent requests", () => {
    expect(needsUserResponse(makeThread())).toBe(false);
    expect(needsUserResponse(makeThread({ hasPendingApprovals: true }))).toBe(true);
    expect(needsUserResponse(makeThread({ hasPendingUserInput: true }))).toBe(true);
    expect(needsUserResponse(makeThread({ pendingSubagentRequest: "approval" }))).toBe(true);
  });
});

describe("classifyInboxThread", () => {
  it("classifies approvals, input, guest requests, and unseen failures as needs-you", () => {
    expect(classifyInboxThread(makeThread({ hasPendingApprovals: true }))).toBe("needs-you");
    expect(classifyInboxThread(makeThread({ hasPendingUserInput: true }))).toBe("needs-you");
    expect(classifyInboxThread(makeThread({ pendingSubagentRequest: "user_input" }))).toBe(
      "needs-you",
    );
    expect(classifyInboxThread(makeThread({ pendingGuestMessageCount: 1 }))).toBe("needs-you");
    expect(
      classifyInboxThread(
        makeThread({
          runtime: { status: "failed", lastErrorClass: null } as never,
          latestRun: {
            status: "failed",
            completedAt: "2027-01-02T00:00:00.000Z",
          } as never,
          lastVisitedAt: "2027-01-01T00:00:00.000Z",
        }),
      ),
    ).toBe("needs-you");
  });

  it("classifies seen failures as read", () => {
    expect(
      classifyInboxThread(
        makeThread({
          runtime: { status: "failed", lastErrorClass: null } as never,
          latestRun: {
            status: "failed",
            completedAt: "2027-01-01T00:00:00.000Z",
          } as never,
          lastVisitedAt: "2027-01-02T00:00:00.000Z",
        }),
      ),
    ).toBe("read");
  });

  it("classifies working, preparing, and waiting threads as in-progress", () => {
    expect(classifyInboxThread(makeThread({ runtime: { status: "running" } as never }))).toBe(
      "in-progress",
    );
    expect(classifyInboxThread(makeThread({ runtime: { status: "preparing" } as never }))).toBe(
      "in-progress",
    );
    expect(
      classifyInboxThread(
        makeThread({
          runtime: { status: "running" } as never,
          blockedOnThreadWait: true,
        }),
      ),
    ).toBe("in-progress");
    expect(classifyInboxThread(makeThread({ remoteWorking: true }))).toBe("in-progress");
  });

  it("classifies unseen completed runs as done and seen or quiet runs as read", () => {
    expect(
      classifyInboxThread(
        makeThread({
          latestRun: {
            status: "completed",
            completedAt: "2027-01-02T00:00:00.000Z",
          } as never,
          lastVisitedAt: "2027-01-01T00:00:00.000Z",
        }),
      ),
    ).toBe("done");
    expect(
      classifyInboxThread(
        makeThread({
          latestRun: {
            status: "completed",
            completedAt: "2027-01-01T00:00:00.000Z",
          } as never,
          lastVisitedAt: "2027-01-02T00:00:00.000Z",
        }),
      ),
    ).toBe("read");
    expect(
      classifyInboxThread(
        makeThread({
          latestRun: {
            status: "completed",
            completedAt: "2027-01-02T00:00:00.000Z",
          } as never,
          source: { latestRunQuiet: true, pendingRuntimeRequest: null },
        }),
      ),
    ).toBe("read");
  });
});

describe("groupInboxThreads", () => {
  it("groups threads in urgency order and preserves relative order within sections", () => {
    const threads: Array<{
      id: string;
      section: "needs-you" | "done" | "read" | "in-progress";
      group?: { id: string } | null;
    }> = [
      { id: "r1", section: "read" },
      { id: "w1", section: "in-progress" },
      { id: "d1", section: "done" },
      { id: "n1", section: "needs-you" },
      { id: "d2", section: "done" },
      { id: "r2", section: "read" },
    ];
    const grouped = groupInboxThreads(threads, (t) => t.section);
    expect(grouped.map((s) => [s.id, s.threads.map((t) => t.id)])).toEqual([
      ["needs-you", ["n1"]],
      ["done", ["d1", "d2"]],
      ["read", ["r1", "r2"]],
      ["in-progress", ["w1"]],
    ]);
  });

  it("keeps thread groups intact at the section of their most urgent member", () => {
    const groupA = { id: "g-a" };
    const groupB = { id: "g-b" };
    const threads = [
      { id: "a1", section: "read" as const, group: groupA },
      { id: "a2", section: "needs-you" as const, group: groupA },
      { id: "b1", section: "in-progress" as const, group: groupB },
      { id: "b2", section: "done" as const, group: groupB },
      { id: "solo", section: "read" as const },
    ];
    const grouped = groupInboxThreads(threads, (t) => t.section);
    expect(grouped.map((s) => [s.id, s.threads.map((t) => t.id)])).toEqual([
      ["needs-you", ["a1", "a2"]],
      ["done", ["b1", "b2"]],
      ["read", ["solo"]],
      ["in-progress", []],
    ]);
  });
});

describe("resolveCollapsedInboxKeys", () => {
  it("hides threads in collapsed sections while keeping the open thread visible", () => {
    const sectionByKey = new Map([
      ["t1", "pinned"],
      ["t2", "pinned"],
      ["t3", "done"],
      ["t4", "read"],
      ["t5", "read"],
    ]);
    const hidden = resolveCollapsedInboxKeys({
      sectionByKey,
      collapsedSections: ["pinned", "read"],
      openThreadKey: "t4",
    });
    expect([...hidden].sort()).toEqual(["t1", "t2", "t5"]);
  });

  it("returns an empty set when nothing is collapsed", () => {
    const sectionByKey = new Map([["t1", "read"]]);
    expect(
      resolveCollapsedInboxKeys({
        sectionByKey,
        collapsedSections: [],
        openThreadKey: null,
      }).size,
    ).toBe(0);
  });
});
