import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { P3ReleaseConflict, P3ReleaseMode } from "@t3tools/contracts/p3/release";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

import { stackedThreadToast, toastManager } from "../../components/ui/toast";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { readProjects } from "../../state/entities";
import { primaryEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { p3ServerEnvironment } from "../state";
import { isForkRepository } from "./release.logic";

/** This fork's release status on this computer, and what can be done about it. */
export function useP3Release() {
  const gt = useGT();
  const messages = useMessages();
  const environmentId = useAtomValue(primaryEnvironmentIdAtom);
  const query = useEnvironmentQuery(
    environmentId === null ? null : p3ServerEnvironment.releaseStatus({ environmentId, input: {} }),
  );
  const canTrigger = useAtomValue(p3ServerEnvironment.triggerRelease.permissionAtom(environmentId));
  const triggerRelease = useAtomCommand(p3ServerEnvironment.triggerRelease);
  const refreshStatus = useAtomCommand(p3ServerEnvironment.refreshReleaseStatus);
  const openThread = useNewThreadHandler();
  const [pending, setPending] = useState(false);

  const run = async (work: () => ReturnType<typeof triggerRelease>, title: string) => {
    setPending(true);
    const result = await work();
    setPending(false);
    if (result._tag === "Success") return query.refresh();
    if (isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title,
        description: thrownErrorMessage(error, messages) ?? gt`GitHub did not accept the request.`,
      }),
    );
  };

  return {
    status: query.data,
    error: query.error,
    pending,
    canTrigger,
    trigger: (mode: P3ReleaseMode) => {
      if (environmentId === null) return;
      void run(
        () => triggerRelease({ environmentId, input: { mode } }),
        gt`Could not start the release`,
      );
    },
    refresh: () => {
      if (environmentId === null) return;
      void run(
        () => refreshStatus({ environmentId, input: { refresh: true } }),
        gt`Could not check for releases`,
      );
    },
    solveInThread: ({ targetTag }: P3ReleaseConflict) => {
      const project = readProjects().find(
        (candidate) =>
          candidate.environmentId === environmentId &&
          isForkRepository(candidate.repositoryIdentity),
      );
      if (project === undefined) {
        toastManager.add(
          stackedThreadToast({
            type: "error",
            title: gt`P3 Code is not among your projects`,
            description: gt`Add your checkout of its repository as a project, then try again.`,
          }),
        );
        return;
      }
      const prompt = gt`Merge T3 Code ${{ tag: targetTag }} into this fork. Create a worktree from \`origin/p3\`, then run \`git fetch upstream refs/tags/${{ tag: targetTag }}:refs/tags/${{ tag: targetTag }}\` and \`git merge --no-ff ${{ tag: targetTag }}\`. Read \`p3/KEEP.md\` before you resolve any conflict, so that none of this fork's customizations are lost. When you finish, run \`node p3/verify.mjs --full\` and show me a summary of the conflicts you resolved. Do not push until I have reviewed it.`;
      void openThread(scopeProjectRef(project.environmentId, project.id), { prompt });
    },
  };
}
