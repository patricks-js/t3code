import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { resolveThreadLastVisitedAt } from "../../components/Sidebar.logic";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useUiStateStore } from "../../uiStateStore";
import {
  classifyInboxThread,
  groupInboxThreads,
  type InboxSectionId,
  resolveCollapsedInboxKeys,
} from "./inbox.logic";

const HIDE_EMPTY_PROJECTS_KEY = "p3.sidebar.hideEmptyProjects";
const COLLAPSED_SECTIONS_KEY = "p3.sidebar.collapsedSections";

const CollapsedSectionsSchema = Schema.Array(Schema.String);
const EMPTY_COLLAPSED_SECTIONS: ReadonlyArray<string> = [];

export function useHideEmptyProjects() {
  return useLocalStorage(HIDE_EMPTY_PROJECTS_KEY, true, Schema.Boolean);
}

function useCollapsedSidebarSections() {
  const [collapsedSections, setCollapsedSections] = useLocalStorage(
    COLLAPSED_SECTIONS_KEY,
    EMPTY_COLLAPSED_SECTIONS,
    CollapsedSectionsSchema,
  );
  const toggleSection = (id: string) =>
    setCollapsedSections((current) =>
      current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
    );
  return [collapsedSections, toggleSection] as const;
}

export function useP3SidebarInbox(input: {
  readonly pinnedThreads: readonly EnvironmentThreadShell[];
  readonly activeThreads: readonly EnvironmentThreadShell[];
  readonly routeThreadKey: string | null;
  readonly enabled: boolean;
  readonly keyOf: (thread: EnvironmentThreadShell) => string;
}) {
  const { pinnedThreads, activeThreads: rawActiveThreads, routeThreadKey, enabled, keyOf } = input;
  const visitedById = useUiStateStore((store) => store.threadLastVisitedAtById);
  const sectionOf = (thread: EnvironmentThreadShell): InboxSectionId =>
    classifyInboxThread({
      ...thread,
      lastVisitedAt: resolveThreadLastVisitedAt(thread.lastVisitedAt, visitedById[keyOf(thread)]),
    });

  // Reading a finished thread keeps it in Done until another thread opens.
  const [opened, setOpened] = useState<{
    readonly key: string | null;
    readonly section: InboxSectionId | null;
  }>({ key: null, section: null });
  if (enabled && opened.key !== routeThreadKey) {
    const currentThread = rawActiveThreads.find((thread) => keyOf(thread) === routeThreadKey);
    setOpened({
      key: routeThreadKey,
      section: currentThread ? sectionOf(currentThread) : null,
    });
  }

  const sections = enabled
    ? groupInboxThreads(rawActiveThreads, (thread) => {
        const section = sectionOf(thread);
        return section === "read" && opened.section === "done" && keyOf(thread) === opened.key
          ? "done"
          : section;
      })
    : null;

  const activeThreads = sections
    ? sections.flatMap((section) => section.threads)
    : rawActiveThreads;
  const [collapsedSections, toggleSection] = useCollapsedSidebarSections();
  const sectionByKey = new Map<string, string>(
    [{ id: "pinned", threads: pinnedThreads }, ...(sections ?? [])].flatMap(({ id, threads }) =>
      threads.map((thread) => [keyOf(thread), id] as const),
    ),
  );
  const collapsedKeys = resolveCollapsedInboxKeys({
    sectionByKey,
    collapsedSections,
    openThreadKey: routeThreadKey,
  });

  return {
    sections,
    activeThreads,
    sectionByKey,
    collapsedSections,
    toggleSection,
    collapsedKeys,
  };
}
