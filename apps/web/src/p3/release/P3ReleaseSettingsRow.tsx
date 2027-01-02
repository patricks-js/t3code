import { part, plural, T, useGT } from "gt-react";

import { SettingsRow } from "../../components/settings/settingsLayout";
import { Button } from "../../components/ui/button";
import { OpenRunButton } from "./P3ReleaseBanner";
import { useP3Release } from "./useP3Release";

/** Where this fork's own commits get published. The sidebar only speaks up about T3 Code's releases. */
export function P3ReleaseSettingsRow() {
  const gt = useGT();
  const release = useP3Release();
  const { status } = release;
  const count = status?.unreleasedForkCommits.count ?? 0;
  const run = status?.activeRun ?? null;
  const running = run?.state === "queued" || run?.state === "in_progress";
  const publishes = release.canTrigger && !running && count > 0 && status?.nextForkTag != null;

  const description =
    release.error !== null
      ? release.error
      : status === null
        ? gt`Checking…`
        : running
          ? gt`GitHub is building a new version. The app offers it when it is ready.`
          : run?.state === "failed"
            ? gt`The last run on GitHub failed.`
            : count > 0
              ? gt`${plural(
                  { count },
                  {
                    one: part`${{ count }} commit is not in a release yet.`,
                    other: part`${{ count }} commits are not in a release yet.`,
                  },
                )}`
              : gt`Every commit is in the latest release.`;

  return (
    <SettingsRow
      title={gt`P3 Code releases`}
      description={description}
      control={
        <div className="flex flex-wrap justify-end gap-2">
          {run !== null && run.url !== null && (running || run.state === "failed") ? (
            <OpenRunButton url={run.url} />
          ) : null}
          {publishes ? (
            <Button
              size="sm"
              variant="outline"
              disabled={release.pending}
              onClick={() => release.trigger("release_fork")}
            >
              {gt`Publish ${{ tag: status.nextForkTag }}`}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={release.pending}
              onClick={release.refresh}
            >
              <T>Check again</T>
            </Button>
          )}
        </div>
      }
    />
  );
}
