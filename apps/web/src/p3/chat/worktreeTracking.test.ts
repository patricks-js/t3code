import type { ThreadStructure } from "@t3tools/client-runtime/state/shell";
import type { VcsRef } from "@t3tools/contracts/git";
import { describe, expect, it } from "vite-plus/test";

import { findAgentWorktree, parseWorktreeAdd, selectWorktreeAdds } from "./worktreeTracking.logic";

const PROJECT_ROOT = "/code/project";
const makeRef = (name: string, worktreePath: string | null, isRemote = false): VcsRef => ({
  name,
  worktreePath,
  isRemote,
  current: worktreePath === PROJECT_ROOT,
  isDefault: name === "main",
});
const REFS = [
  makeRef("current-branch", PROJECT_ROOT),
  makeRef("main", null),
  makeRef("feature/sms", `${PROJECT_ROOT}/.claude/worktrees/sms`),
];
const find = (adds: string, refs = REFS, dismissed: ReadonlyArray<string> = []) =>
  findAgentWorktree({
    adds,
    refs,
    projectCwd: PROJECT_ROOT,
    isDismissed: (worktreePath) => dismissed.includes(worktreePath),
  });
const makeStructure = (...commands: Array<[input: string, status: string]>) =>
  ({
    turnItems: commands.map(([input, status]) => ({ type: "command_execution", input, status })),
  }) as unknown as ThreadStructure;

describe("selectWorktreeAdds", () => {
  it("keeps completed git worktree add arguments without chained commands", () => {
    expect(
      selectWorktreeAdds(
        makeStructure(
          ["git worktree add -b a .wt/a origin/main && git -C .wt/a status", "completed"],
          ["git -C $ROOT worktree add \\\n  $ROOT/.wt/b b; ls", "completed"],
          ["git worktree add .wt/c", "failed"],
          ["git worktree list", "completed"],
        ),
      ),
    ).toBe("-b a .wt/a origin/main\n$ROOT/.wt/b b");
    expect(selectWorktreeAdds(null)).toBe("");
  });
});

describe("parseWorktreeAdd", () => {
  it.each([
    ["--no-track -b f/sms .claude/worktrees/sms origin/main", "f/sms", ".claude/worktrees/sms"],
    ["-q $ROOT/.claude/worktrees/sms f/sms", "f/sms", ".claude/worktrees/sms"],
    ['"../my folder" -b f/sms 2>&1', "f/sms", "my folder"],
    ["$DIR -b f/sms", "f/sms", null],
    ["/code/project-sms", null, "code/project-sms"],
    ['--reason "parallel task" -B f/sms .wt/sms', "f/sms", ".wt/sms"],
  ])("%s", (args, branch, pathSuffix) => {
    expect(parseWorktreeAdd(args)).toEqual({ branch, pathSuffix });
  });
});

describe("findAgentWorktree", () => {
  const sms = { branch: "feature/sms", worktreePath: `${PROJECT_ROOT}/.claude/worktrees/sms` };

  it("matches a worktree by branch name or trailing path", () => {
    expect(find("-b feature/sms $DIR origin/main")).toEqual(sms);
    expect(find("-b old-name .claude/worktrees/sms origin/main")).toEqual(sms);
  });

  it("ignores removed worktrees, the main project root, and empty input", () => {
    expect(find("-b deleted .claude/worktrees/deleted")).toBeNull();
    expect(find("../x current-branch")).toBeNull();
    expect(find("")).toBeNull();
  });

  it("skips dismissed worktrees and tracks a subsequent one", () => {
    const refs = [...REFS, makeRef("other", "/code/other")];
    expect(find("-b feature/sms a", REFS, [sms.worktreePath])).toBeNull();
    expect(find("-b feature/sms a\n-b other ../other", refs, [sms.worktreePath])).toEqual({
      branch: "other",
      worktreePath: "/code/other",
    });
  });

  it("returns null when multiple live worktrees match", () => {
    const refs = [...REFS, makeRef("other", "/code/other")];
    expect(find("-b feature/sms a\n-b other ../other", refs)).toBeNull();
    expect(find("-b feature/sms a\n-b other ../other")).toEqual(sms);
  });
});
