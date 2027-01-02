import type { ServerProviderState } from "@t3tools/contracts/server";

export interface P3PickerVisibilityCandidate {
  readonly enabled: boolean;
  readonly installed: boolean;
  readonly status: ServerProviderState;
}

// Upstream enables default CLIs such as Codex even when the binary is missing; hide
// enabled providers whose probe failed because the executable is not installed.
export function isP3ProviderInstancePickerVisible(entry: P3PickerVisibilityCandidate): boolean {
  return entry.enabled && (entry.installed || entry.status !== "error");
}
