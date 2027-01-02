import * as Schema from "effect/Schema";
import { msg } from "gt-react";

import type { ComposerTrigger } from "@t3tools/shared/composerTrigger";
import type { ComposerCommandItem } from "../../components/chat/ComposerCommandMenu";
import type { MessageResolver } from "~/i18n/messages";

export const SkillUsage = Schema.Record(
  Schema.String,
  Schema.Struct({ count: Schema.Number, lastUsedAt: Schema.Number }),
);
export type SkillUsage = typeof SkillUsage.Type;

export const SKILL_USAGE_STORAGE_KEY = "p3:skill-usage";
export const INITIAL_SKILL_USAGE: SkillUsage = {};

export type SlashMenuSection = "skills" | "commands";

export const SLASH_MENU_BACK_ID = "menu:back";
const TOP_SECTION_LIMIT = 4;
const DEFAULT_TOP_COMMANDS = new Set(["model", "clear", "compact", "usage"]);
const USAGE_HALF_LIFE_MS = 7 * 24 * 3600 * 1000;

const FLOATING_GAP_PX = 8;
const FLOATING_WIDTH_PX = 350;
// Aligns the menu row text, not the card edge, with the typed "/".
const FLOATING_TEXT_INSET_PX = 16;

export interface SlashMenuGroup {
  readonly title: string | null;
  readonly items: ReadonlyArray<ComposerCommandItem>;
}

/** Suppresses the `$` skill trigger so `/` is the single entry point while keeping `:skill`. */
export function withoutDollarTrigger(
  trigger: ComposerTrigger | null,
  text: string,
): ComposerTrigger | null {
  return trigger?.kind === "skill" && text[trigger.rangeStart] !== ":" ? null : trigger;
}

export function recordSkillUsage(usage: SkillUsage, name: string, now: number): SkillUsage {
  return { ...usage, [name]: { count: (usage[name]?.count ?? 0) + 1, lastUsedAt: now } };
}

function usageScore(usage: SkillUsage, name: string, now: number): number {
  const entry = usage[name];
  if (!entry) return 0;
  return entry.count * Math.max(0.5 ** ((now - entry.lastUsedAt) / USAGE_HALF_LIFE_MS), 0.1);
}

function itemName(item: ComposerCommandItem): string {
  if (item.type === "skill") return item.skill.name;
  if (item.type === "provider-slash-command") return item.command.name;
  return item.type === "slash-command" ? item.command : "";
}

function sectionEntry(
  section: SlashMenuSection | null,
  id: string,
  label: string,
): ComposerCommandItem {
  return { id, type: "menu-section", section, label, description: "" };
}

/** 0: exact name, 1: prefix, 2: substring, 3: matched elsewhere (e.g. description). */
function matchRank(item: ComposerCommandItem, query: string): number {
  const name = itemName(item).toLowerCase();
  const shortName = name.slice(name.lastIndexOf(":") + 1);
  if (name === query || shortName === query) return 0;
  if (name.startsWith(query) || shortName.startsWith(query)) return 1;
  return name.includes(query) ? 2 : 3;
}

/**
 * Splits `/` menu results into compact Skills and Commands sections with most-used skills first
 * and drill-down rows for the rest.
 */
export function organizeSlashMenu(
  m: MessageResolver,
  found: ReadonlyArray<ComposerCommandItem>,
  usage: SkillUsage,
  section: SlashMenuSection | null,
  now: number,
  query = "",
): SlashMenuGroup[] {
  const byName = found.filter((item) => matchRank(item, query) < 3);
  const items = byName.length > 0 ? byName : found;
  // Before workspace skills finish scanning, providers report skills as plain slash commands.
  const hasExplicitSkills = items.some((item) => item.type === "skill");
  const isSkill = (item: ComposerCommandItem) =>
    item.type === "skill" ||
    (!hasExplicitSkills &&
      item.type === "provider-slash-command" &&
      usage[item.command.name] !== undefined);
  const isPluginSkill = (item: ComposerCommandItem) => Number(itemName(item).includes(":"));
  const compareByRank = (a: ComposerCommandItem, b: ComposerCommandItem) =>
    matchRank(a, query) - matchRank(b, query);

  const skills = items.filter(isSkill).toSorted((a, b) => {
    if (query && (compareByRank(a, b) !== 0 || matchRank(a, query) >= 2)) {
      return compareByRank(a, b);
    }
    return (
      usageScore(usage, itemName(b), now) - usageScore(usage, itemName(a), now) ||
      isPluginSkill(a) - isPluginSkill(b) ||
      itemName(a).localeCompare(itemName(b))
    );
  });

  const seenNames = new Set<string>();
  const commands = items
    .filter((item) => {
      const name = itemName(item);
      if (isSkill(item) || seenNames.has(name)) return false;
      seenNames.add(name);
      return true;
    })
    .toSorted(query ? compareByRank : () => 0);

  const allSkillsLabel = m(query ? msg("All matching skills") : msg("All skills"));
  const allCommandsLabel = m(query ? msg("All matching commands") : msg("All commands"));
  if (section === "skills" && skills.length > 0) {
    return [
      { title: null, items: [sectionEntry(null, SLASH_MENU_BACK_ID, allSkillsLabel), ...skills] },
    ];
  }
  if (section === "commands" && commands.length > 0) {
    return [
      {
        title: null,
        items: [sectionEntry(null, SLASH_MENU_BACK_ID, allCommandsLabel), ...commands],
      },
    ];
  }

  const topCommands = query
    ? commands.slice(0, TOP_SECTION_LIMIT)
    : commands.filter((item) => DEFAULT_TOP_COMMANDS.has(itemName(item)));
  const groups: SlashMenuGroup[] = [
    {
      title: m(msg("Skills")),
      items: [
        ...skills.slice(0, TOP_SECTION_LIMIT),
        ...(skills.length > TOP_SECTION_LIMIT
          ? [sectionEntry("skills", "menu:skills", allSkillsLabel)]
          : []),
      ],
    },
    {
      title: m(msg("Commands")),
      items: [
        ...topCommands,
        ...(commands.length > topCommands.length
          ? [sectionEntry("commands", "menu:commands", allCommandsLabel)]
          : []),
      ],
    },
  ];
  const [firstSkill, firstCommand] = [skills[0], commands[0]];
  if (query && firstSkill && firstCommand && compareByRank(firstCommand, firstSkill) < 0) {
    groups.reverse();
  }
  return groups.filter((group) => group.items.length > 0);
}

/** First ArrowDown inside an opened section lands on the first entry rather than the back row. */
export function nextSlashMenuIndex(
  items: ReadonlyArray<{ id: string }>,
  activeItemId: string | null,
  key: "ArrowDown" | "ArrowUp",
): number {
  const current = items.findIndex((item) => item.id === activeItemId);
  if (current === -1) {
    if (key === "ArrowUp") return items.length - 1;
    return items[0]?.id === SLASH_MENU_BACK_ID && items.length > 1 ? 1 : 0;
  }
  return (current + (key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
}

function findSlashCaretRect(
  view: Window,
  composer: HTMLElement,
  queryLength: number,
): DOMRect | null {
  const selection = view.getSelection();
  const node = selection?.focusNode;
  if (!selection || !(node instanceof Text) || !composer.contains(node)) return null;
  const start = selection.focusOffset - queryLength - 1;
  if (start < 0 || node.data[start] !== "/") return null;
  const range = node.ownerDocument.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + 1);
  const rect = range.getBoundingClientRect();
  return rect.height > 0 ? rect : null;
}

export function computeFloatingSlashPosition(input: {
  readonly view: Window;
  readonly composer: HTMLElement;
  readonly rect: DOMRect;
  readonly drawerInset: number;
  readonly drawerWidth: number;
  readonly queryLength: number;
  readonly canOverflowTop: boolean;
}): {
  readonly bottom: number;
  readonly left: number;
  readonly maxHeight: number;
  readonly width: number;
} {
  const { view, composer, rect, drawerInset, drawerWidth, queryLength, canOverflowTop } = input;
  const slash = findSlashCaretRect(view, composer, queryLength);
  const floatingWidth = Math.min(drawerWidth, FLOATING_WIDTH_PX);
  const spaceAbove = (slash?.top ?? rect.top) - FLOATING_GAP_PX;
  const bottom = view.innerHeight - spaceAbove;
  const floorHeight = Math.max(96, spaceAbove - 24);
  const maxHeight = canOverflowTop ? floorHeight : Math.min(floorHeight, view.innerHeight);
  return {
    bottom: canOverflowTop ? bottom : Math.min(bottom, view.innerHeight - maxHeight),
    left: slash
      ? Math.max(
          rect.left,
          Math.min(slash.left - FLOATING_TEXT_INSET_PX, rect.right - floatingWidth),
        )
      : rect.left + drawerInset,
    maxHeight,
    width: floatingWidth,
  };
}
