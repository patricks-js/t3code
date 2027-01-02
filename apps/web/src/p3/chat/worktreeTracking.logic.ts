import type { ThreadStructure } from "@t3tools/client-runtime/state/shell";
import type { VcsRef } from "@t3tools/contracts/git";

import { resolveBranchSelectionTarget } from "../../components/BranchToolbar.logic";

const WORKTREE_ADD_RE = /\bgit\b[^\n;&|]*?\sworktree\s+add\s+([^\n;&|]+)/g;
const SHELL_WORD_RE = /"([^"]*)"|'([^']*)'|(\S+)/g;

export interface ParsedWorktreeAdd {
  readonly branch: string | null;
  readonly pathSuffix: string | null;
}

/** Completed `git worktree add` argument strings for the thread, joined as a stable string. */
export function selectWorktreeAdds(structure: ThreadStructure | null): string {
  const adds: string[] = [];
  for (const item of structure?.turnItems ?? []) {
    if (item.type !== "command_execution" || item.status !== "completed") continue;
    if (!item.input.includes("worktree")) continue;
    for (const [, args] of item.input.replaceAll("\\\n", " ").matchAll(WORKTREE_ADD_RE)) {
      if (args !== undefined) adds.push(args.trim());
    }
  }
  return [...new Set(adds)].join("\n");
}

export function parseWorktreeAdd(args: string): ParsedWorktreeAdd {
  const words = [...args.matchAll(SHELL_WORD_RE)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
  const positionals: string[] = [];
  let newBranch: string | null = null;
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    if (word === "-b" || word === "-B") newBranch = words[(index += 1)] ?? null;
    else if (word === "--reason") index += 1;
    else if (!word.startsWith("-") && !/^\d*[<>]/.test(word)) positionals.push(word);
  }
  // Leading shell variables or relative prefixes can't be resolved here, so compare by trailing path.
  const stripped = (positionals[0] ?? "").replace(/^(?:\$\{?\w+\}?|~|\.{1,2})(?:\/|$)/, "");
  const pathSuffix = stripped.replace(/^(?:\.{1,2}\/)+/, "").replace(/^\/|\/$/g, "");
  return {
    branch: newBranch ?? positionals[1] ?? null,
    pathSuffix: pathSuffix === "" || pathSuffix.includes("$") ? null : pathSuffix,
  };
}

/**
 * Returns the single live worktree created by the agent in the terminal, or null if none or
 * multiple remain (multiple worktrees indicate fan-out work where none uniquely owns the thread).
 */
export function findAgentWorktree(input: {
  readonly adds: string;
  readonly refs: ReadonlyArray<VcsRef>;
  readonly projectCwd: string;
  readonly isDismissed: (worktreePath: string) => boolean;
}): { readonly branch: string; readonly worktreePath: string } | null {
  if (input.adds === "") return null;
  const parsedAdds = input.adds.split("\n").map(parseWorktreeAdd);
  const matches = input.refs.flatMap((ref) => {
    if (ref.isRemote) return [];
    const worktreePath = resolveBranchSelectionTarget({
      activeProjectCwd: input.projectCwd,
      activeWorktreePath: null,
      refName: ref,
    }).nextWorktreePath;
    if (worktreePath === null || input.isDismissed(worktreePath)) return [];
    const created = parsedAdds.some(
      (add) =>
        add.branch === ref.name ||
        (add.pathSuffix !== null && worktreePath.endsWith(`/${add.pathSuffix}`)),
    );
    return created ? [{ branch: ref.name, worktreePath }] : [];
  });
  return matches.length === 1 ? matches[0]! : null;
}
