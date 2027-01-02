import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  type ThreadListRowStatusInput,
} from "@t3tools/client-runtime/state/thread-status";
import { type M, type Msg, msg } from "gt-react";

export function shouldKeepEmptyProjectFolder(input: {
  readonly hideEmptyProjects: boolean;
  readonly hasScopedProjects: boolean;
  readonly archived: boolean;
}): boolean {
  return !input.hideEmptyProjects && (input.hasScopedProjects || !input.archived);
}

export function needsUserResponse(thread: {
  readonly hasPendingApprovals: boolean;
  readonly hasPendingUserInput: boolean;
  readonly pendingSubagentRequest?: unknown;
}): boolean {
  return (
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest != null
  );
}

export type InboxSectionId = "needs-you" | "done" | "read" | "in-progress";

const INBOX_SECTIONS: ReadonlyArray<{
  readonly id: InboxSectionId;
  readonly title: string | Msg;
}> = [
  { id: "needs-you", title: msg({ context: "sidebar section" })`Needs you` },
  { id: "done", title: msg({ context: "sidebar section" })`Done` },
  { id: "read", title: msg({ context: "sidebar section" })`Already read` },
  { id: "in-progress", title: msg({ context: "sidebar section" })`In progress` },
];

export function inboxSectionTitle(id: InboxSectionId, messages: M): string {
  const section = INBOX_SECTIONS.find((entry) => entry.id === id);
  return section ? messages(section.title) : id;
}

export function classifyInboxThread(
  thread: ThreadListRowStatusInput & {
    readonly hasPendingApprovals: boolean;
    readonly hasPendingUserInput: boolean;
    readonly pendingSubagentRequest?: unknown;
  },
): InboxSectionId {
  const status = resolveThreadListRowStatus(thread);
  if (
    needsUserResponse(thread) ||
    status === "approval" ||
    status === "input" ||
    status === "action" ||
    status === "request" ||
    status === "failed"
  ) {
    return "needs-you";
  }
  if (status === "preparing" || status === "working" || status === "waiting") {
    return "in-progress";
  }
  return hasUnseenCompletion(thread) ? "done" : "read";
}

/** Group threads by urgency. A thread group stays intact at the rank of its most urgent member. */
export function groupInboxThreads<
  TThread extends { readonly group?: { readonly id: string } | null | undefined },
>(
  threads: ReadonlyArray<TThread>,
  sectionOf: (thread: TThread) => InboxSectionId,
): ReadonlyArray<{ readonly id: InboxSectionId; readonly threads: ReadonlyArray<TThread> }> {
  const rankOf = (thread: TThread) =>
    INBOX_SECTIONS.findIndex(({ id }) => id === sectionOf(thread));
  const groupRank = new Map<string, number>();
  for (const thread of threads) {
    if (!thread.group) continue;
    const current = groupRank.get(thread.group.id) ?? INBOX_SECTIONS.length;
    groupRank.set(thread.group.id, Math.min(rankOf(thread), current));
  }
  return INBOX_SECTIONS.map(({ id }, index) => ({
    id,
    threads: threads.filter(
      (thread) => (thread.group ? groupRank.get(thread.group.id) : rankOf(thread)) === index,
    ),
  }));
}

export function resolveCollapsedInboxKeys(input: {
  readonly sectionByKey: ReadonlyMap<string, string>;
  readonly collapsedSections: ReadonlyArray<string>;
  readonly openThreadKey: string | null;
}): ReadonlySet<string> {
  if (input.collapsedSections.length === 0) return new Set();
  const collapsedSet = new Set(input.collapsedSections);
  const hidden = new Set<string>();
  for (const [key, sectionId] of input.sectionByKey) {
    if (key !== input.openThreadKey && collapsedSet.has(sectionId)) {
      hidden.add(key);
    }
  }
  return hidden;
}
