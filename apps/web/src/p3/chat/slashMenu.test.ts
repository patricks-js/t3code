import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";
import type { Msg } from "gt-react";

import type { ComposerCommandItem } from "../../components/chat/ComposerCommandMenu";
import type { MessageResolver } from "~/i18n/messages";
import {
  INITIAL_SKILL_USAGE,
  nextSlashMenuIndex,
  organizeSlashMenu,
  recordSkillUsage,
  SLASH_MENU_BACK_ID,
  withoutDollarTrigger,
} from "./slashMenu.logic";

const resolveMessage = ((message: string | Msg) =>
  typeof message === "string" ? message : String(message)) as MessageResolver;

const NOW = Date.UTC(2027, 0, 10);
const DAY_MS = 24 * 3600 * 1000;

const PROVIDER = ProviderDriverKind.make("claudeAgent");

function makeSkill(name: string, description = ""): ComposerCommandItem {
  return {
    id: `skill:claudeAgent:${name}`,
    type: "skill",
    provider: PROVIDER,
    skill: { name, path: `.claude/skills/${name}/SKILL.md`, enabled: true },
    label: `/${name}`,
    description,
  };
}

function makeCommand(
  command: "model" | "clear" | "fork" | "side" | "btw" | "secret" | "wrapped",
  description = "",
): ComposerCommandItem {
  return {
    id: `slash:${command}`,
    type: "slash-command",
    command,
    label: `/${command}`,
    description,
  };
}

function makeProviderCommand(name: string, description = ""): ComposerCommandItem {
  return {
    id: `provider-slash-command:claudeAgent:${name}`,
    type: "provider-slash-command",
    provider: PROVIDER,
    command: { name },
    label: `/${name}`,
    description,
  };
}

describe("withoutDollarTrigger", () => {
  it("suppresses $ skill triggers while keeping : skill triggers and other trigger kinds", () => {
    expect(
      withoutDollarTrigger(
        { kind: "skill", query: "review", rangeStart: 0, rangeEnd: 7 },
        "$review",
      ),
    ).toBeNull();
    expect(
      withoutDollarTrigger(
        { kind: "skill", query: "review", rangeStart: 0, rangeEnd: 7 },
        ":review",
      ),
    ).toEqual({ kind: "skill", query: "review", rangeStart: 0, rangeEnd: 7 });
    expect(
      withoutDollarTrigger(
        { kind: "slash-command", query: "model", rangeStart: 0, rangeEnd: 6 },
        "/model",
      ),
    ).toEqual({ kind: "slash-command", query: "model", rangeStart: 0, rangeEnd: 6 });
    expect(withoutDollarTrigger(null, "hello")).toBeNull();
  });
});

describe("organizeSlashMenu", () => {
  it("splits skills and commands, caps top sections, and adds drill-down entries", () => {
    const items: ComposerCommandItem[] = [
      makeCommand("model"),
      makeCommand("clear"),
      makeCommand("fork"),
      makeCommand("side"),
      makeProviderCommand("compact"),
      makeProviderCommand("usage"),
      makeProviderCommand("model"),
      makeSkill("zeta"),
      makeSkill("alpha"),
      makeSkill("beta"),
      makeSkill("gamma"),
      makeSkill("plugin:delta"),
    ];

    const groups = organizeSlashMenu(resolveMessage, items, INITIAL_SKILL_USAGE, null, NOW);
    expect(groups.map((group) => group.title)).toEqual(["Skills", "Commands"]);
    expect(groups[0]?.items.map((item) => item.id)).toEqual([
      "skill:claudeAgent:alpha",
      "skill:claudeAgent:beta",
      "skill:claudeAgent:gamma",
      "skill:claudeAgent:zeta",
      "menu:skills",
    ]);
    expect(groups[1]?.items.map((item) => item.id)).toEqual([
      "slash:model",
      "slash:clear",
      "provider-slash-command:claudeAgent:compact",
      "provider-slash-command:claudeAgent:usage",
      "menu:commands",
    ]);
  });

  it("ranks recently used skills higher with time decay", () => {
    let usage = recordSkillUsage(INITIAL_SKILL_USAGE, "old-skill", NOW - 30 * DAY_MS);
    usage = recordSkillUsage(usage, "old-skill", NOW - 30 * DAY_MS);
    usage = recordSkillUsage(usage, "recent-skill", NOW - DAY_MS);

    const groups = organizeSlashMenu(
      resolveMessage,
      [makeSkill("alpha"), makeSkill("old-skill"), makeSkill("recent-skill")],
      usage,
      null,
      NOW,
    );
    expect(groups[0]?.items.map((item) => item.id)).toEqual([
      "skill:claudeAgent:recent-skill",
      "skill:claudeAgent:old-skill",
      "skill:claudeAgent:alpha",
    ]);
  });

  it("renders a single untitled group with a back row when a section is open", () => {
    const items = [makeSkill("alpha"), makeSkill("beta"), makeCommand("model")];
    const groups = organizeSlashMenu(resolveMessage, items, INITIAL_SKILL_USAGE, "skills", NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.title).toBeNull();
    expect(groups[0]?.items[0]).toMatchObject({
      id: SLASH_MENU_BACK_ID,
      type: "menu-section",
      section: null,
      label: "All skills",
    });
    expect(groups[0]?.items.slice(1).map((item) => item.id)).toEqual([
      "skill:claudeAgent:alpha",
      "skill:claudeAgent:beta",
    ]);
  });

  it("promotes Commands above Skills when a command matches the query better", () => {
    const items = [makeSkill("remodel"), makeCommand("model")];
    const groups = organizeSlashMenu(
      resolveMessage,
      items,
      INITIAL_SKILL_USAGE,
      null,
      NOW,
      "model",
    );
    expect(groups.map((group) => group.title)).toEqual(["Commands", "Skills"]);
  });
});

describe("nextSlashMenuIndex", () => {
  it("skips the back entry on the first ArrowDown when nothing is highlighted", () => {
    const items = [{ id: SLASH_MENU_BACK_ID }, { id: "skill:a" }, { id: "skill:b" }];
    expect(nextSlashMenuIndex(items, null, "ArrowDown")).toBe(1);
    expect(nextSlashMenuIndex(items, null, "ArrowUp")).toBe(2);
    expect(nextSlashMenuIndex(items, "skill:b", "ArrowDown")).toBe(0);
  });
});
