import type { P3ReleaseStatus } from "@t3tools/contracts/p3/release";
import { T, Var } from "gt-react";
import { memo, useEffect, useRef } from "react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { ensureLocalApi } from "../../localApi";
import { finishedReleaseKey, resolveReleaseNotice } from "./release.logic";
import { useP3Release } from "./useP3Release";

/** Has the app look for its own update once the build of a new version has finished. */
function useCheckForFinishedRelease(status: P3ReleaseStatus | null) {
  const checked = useRef<string | null>(null);
  const key = status === null ? null : finishedReleaseKey(status);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- GitHub finishing a build is an outside event, and the desktop updater has to be told.
  useEffect(() => {
    if (key === null || checked.current === key) return;
    checked.current = key;
    void window.desktopBridge?.checkForUpdate().catch(() => undefined);
  }, [key]);
}

export const P3ReleaseBanner = memo(function P3ReleaseBanner() {
  const release = useP3Release();
  useCheckForFinishedRelease(release.status);
  const notice = release.status === null ? null : resolveReleaseNotice(release.status);
  if (notice === null) return null;

  if (notice.kind === "building") {
    const { url } = notice.run;
    return (
      <Alert variant="sidebar" data-p3="release">
        <AlertTitle>
          <T>Building P3 Code…</T>
        </AlertTitle>
        {url === null ? null : (
          <AlertAction>
            <OpenRunButton url={url} />
          </AlertAction>
        )}
      </Alert>
    );
  }
  if (notice.kind === "conflict") {
    const { conflict } = notice;
    return (
      <Alert variant="sidebar" data-p3="release">
        <AlertTitle>
          {conflict.kind === "merge" ? (
            <T>
              Conflict merging T3 Code <Var>{conflict.targetTag}</Var>
            </T>
          ) : (
            <T>
              T3 Code <Var>{conflict.targetTag}</Var> failed the checks
            </T>
          )}
        </AlertTitle>
        <AlertDescription>
          <T>Your version stays as it is until this is solved.</T>
          <div className="mt-1.5 flex flex-wrap justify-end gap-1">
            <Button size="xs" onClick={() => release.solveInThread(conflict)}>
              <T>Solve in a chat</T>
            </Button>
            {conflict.runUrl === null ? null : <OpenRunButton url={conflict.runUrl} />}
          </div>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert variant="sidebar" data-p3="release">
      <AlertTitle>
        <T>
          T3 Code <Var>{notice.tag}</Var> is out
        </T>
      </AlertTitle>
      {release.canTrigger ? (
        <AlertAction>
          <Button
            size="xs"
            disabled={release.pending}
            onClick={() => release.trigger("sync_and_release")}
          >
            <T>Sync and release</T>
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  );
});

export function OpenRunButton({ url }: { readonly url: string }) {
  return (
    <Button
      size="xs"
      variant="outline"
      onClick={() => void ensureLocalApi().shell.openExternal(url)}
    >
      <T>View on GitHub</T>
    </Button>
  );
}
