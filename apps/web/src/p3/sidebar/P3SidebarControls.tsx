import { useGT } from "gt-react";

import { SettingsRow } from "../../components/settings/settingsLayout";
import { CollapsibleSectionHeader } from "../../components/ui/collapsible-section-header";
import { Switch } from "../../components/ui/switch";
import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { useHideEmptyProjects } from "./useP3Sidebar";

/** Switches between the urgency-grouped Inbox view and the Projects folder view. */
export function P3SidebarViewToggle() {
  const gt = useGT();
  const byProject = useClientSettings((settings) => settings.boringSidebarEnabled);
  return (
    <div
      data-p3="sidebar-view-toggle"
      role="group"
      aria-label={gt`Sidebar view`}
      className="mt-1.5 grid grid-cols-2 rounded-md bg-foreground/6 p-0.5 text-xs"
    >
      {[
        { label: gt({ context: "sidebar view" })`Inbox`, projects: false },
        { label: gt({ context: "sidebar view" })`Projects`, projects: true },
      ].map(({ label, projects }) => (
        <button
          key={projects ? "projects" : "inbox"}
          type="button"
          aria-pressed={byProject === projects}
          onClick={() => void updateClientSettings({ boringSidebarEnabled: projects })}
          className="h-6 cursor-pointer rounded-sm text-sidebar-muted-foreground outline-none transition-colors hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-foreground/12 aria-pressed:font-medium aria-pressed:text-sidebar-foreground"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function P3SidebarSectionHeader({
  id,
  title,
  count,
  collapsed,
  onToggle,
}: {
  readonly id: string;
  readonly title: string;
  readonly count: number;
  readonly collapsed: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <li data-p3="sidebar-section-item" className="mx-0.5 mt-3 mb-0.5 list-none first:mt-0">
      <CollapsibleSectionHeader
        data-p3="sidebar-section-header"
        data-sidebar-row={`shelf:${id}`}
        expanded={!collapsed}
        onClick={onToggle}
        accessory={<span className="font-normal tabular-nums">{count}</span>}
      >
        {title}
      </CollapsibleSectionHeader>
    </li>
  );
}

export function P3HideEmptyProjectsRow() {
  const [hideEmptyProjects, setHideEmptyProjects] = useHideEmptyProjects();
  const gt = useGT();
  return (
    <SettingsRow
      data-p3="hide-empty-projects"
      title={gt`Hide empty projects`}
      devicePreference
      className="px-0 py-2 sm:px-0"
      description={gt`Hide folders with no visible threads. Projects stay available when you start a new thread.`}
      control={
        <Switch
          checked={hideEmptyProjects}
          onCheckedChange={(checked) => setHideEmptyProjects(Boolean(checked))}
          aria-label={gt`Hide empty projects`}
        />
      }
    />
  );
}
