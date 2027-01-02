import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ThreadStructureRuntime } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { isWorktreeChangeBlocked } from "../../components/BranchToolbar.logic";
import { useStableCallback } from "../../hooks/useStableCallback";
import { readThreadShell, useThreadStructureValue } from "../../state/entities";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { vcsEnvironment } from "../../state/vcs";
import { findAgentWorktree, selectWorktreeAdds } from "./worktreeTracking.logic";

const MAX_SETTLED = 100;

interface WorktreeTrackingState {
  /** Worktree path detected for a thread before the server attaches it. */
  readonly displayed: Readonly<Record<string, string>>;
  /** Worktrees already attached or dismissed by a manual branch switch. */
  readonly settled: ReadonlyArray<string>;
}

const useWorktreeTrackingStore = create<WorktreeTrackingState>()(
  persist((): WorktreeTrackingState => ({ displayed: {}, settled: [] }), {
    name: "p3:worktree-tracking",
    partialize: ({ settled }) => ({ settled }),
  }),
);

function setDisplayedWorktree(threadKey: string, worktreePath: string | null) {
  const { displayed } = useWorktreeTrackingStore.getState();
  if ((displayed[threadKey] ?? null) === worktreePath) return;
  const { [threadKey]: _previous, ...rest } = displayed;
  useWorktreeTrackingStore.setState({
    displayed: worktreePath === null ? rest : { ...rest, [threadKey]: worktreePath },
  });
}

const settledKey = (threadKey: string, worktreePath: string) => `${threadKey}|${worktreePath}`;

function markWorktreeSettled(threadKey: string, worktreePath: string) {
  const { settled } = useWorktreeTrackingStore.getState();
  useWorktreeTrackingStore.setState({
    settled: [...settled, settledKey(threadKey, worktreePath)].slice(-MAX_SETTLED),
  });
}

/** A manually selected branch takes precedence over the tracked terminal worktree. */
export function stopWorktreeTracking(threadRef: ScopedThreadRef) {
  const threadKey = scopedThreadKey(threadRef);
  const worktreePath = useWorktreeTrackingStore.getState().displayed[threadKey];
  if (worktreePath === undefined) return;
  markWorktreeSettled(threadKey, worktreePath);
  setDisplayedWorktree(threadKey, null);
}

export function useDisplayedWorktree(threadRef: ScopedThreadRef): string | null {
  const threadKey = scopedThreadKey(threadRef);
  return useWorktreeTrackingStore((state) => state.displayed[threadKey] ?? null);
}

/**
 * Tracks a git worktree created by the agent in the terminal: displays it immediately,
 * then attaches it to the thread once the active turn finishes.
 */
export function useWorktreeTracking(input: {
  readonly threadRef: ScopedThreadRef;
  /** `null` when tracking should be inactive (draft, already in a worktree, or missing permissions). */
  readonly detailRef: ScopedThreadRef | null;
  readonly projectCwd: string | null;
  readonly runtime: ThreadStructureRuntime | null;
}): void {
  const { threadRef, detailRef, projectCwd, runtime } = input;
  const { environmentId, threadId } = threadRef;
  const threadKey = scopedThreadKey(threadRef);
  const adds = useThreadStructureValue(detailRef, selectWorktreeAdds);
  const readRefs = useAtomCommand(vcsEnvironment.readRefs, { reportFailure: false });
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const turnRunning = isWorktreeChangeBlocked({
    runtime,
    currentWorktreePath: null,
    nextWorktreePath: "",
  });

  const syncWorktree = useStableCallback(async (attach: boolean, isStale: () => boolean) => {
    if (projectCwd === null) return;
    const refsResult = await readRefs({
      environmentId,
      input: { cwd: projectCwd, refKind: "local", refresh: true, limit: 200 },
    });
    if (isStale() || refsResult._tag !== "Success") return;
    const { settled } = useWorktreeTrackingStore.getState();
    const detected = findAgentWorktree({
      adds,
      refs: refsResult.value.refs,
      projectCwd,
      isDismissed: (worktreePath) => settled.includes(settledKey(threadKey, worktreePath)),
    });
    setDisplayedWorktree(threadKey, detected?.worktreePath ?? null);
    if (detected === null || !attach) return;
    if (readThreadShell(threadRef)?.worktreePath !== null) return;
    // A rejection (queued message started or background task active) retries after the next turn.
    const updateResult = await updateThreadMetadata({
      environmentId,
      input: { threadId, branch: detected.branch, worktreePath: detected.worktreePath },
    });
    if (updateResult._tag === "Success") markWorktreeSettled(threadKey, detected.worktreePath);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- terminal commands create and remove git worktrees externally, so re-read git refs on each new worktree add and when a turn settles
  useEffect(() => {
    if (adds === "") {
      setDisplayedWorktree(threadKey, null);
      return;
    }
    let stale = false;
    void syncWorktree(!turnRunning, () => stale);
    return () => {
      stale = true;
    };
  }, [adds, syncWorktree, threadKey, turnRunning]);
}
