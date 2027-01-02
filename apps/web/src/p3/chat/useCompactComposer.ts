import { useState } from "react";

import {
  type CompactComposerMode,
  nextKeepsStackedComposer,
  resolveCompactComposerMode,
  shouldStackComposer,
} from "./compactComposer.logic";

export interface UseCompactComposerModeInput {
  readonly draftKey: string;
  readonly prompt: string;
  readonly hasMultilinePrompt: boolean;
  readonly imageCount: number;
  readonly preparingImageCount: number;
  readonly fileCount: number;
  readonly queuedAttachmentCount: number;
  readonly isMobileViewport: boolean;
  readonly hasPendingUserInput: boolean;
  readonly hasResumeCompactionTokens: boolean;
  readonly hasSubmissionError: boolean;
  readonly hasPendingKeys: boolean;
  readonly isNewConversation: boolean;
}

export function useCompactComposerMode(input: UseCompactComposerModeInput): CompactComposerMode {
  const wantsStacked = shouldStackComposer({
    hasMultilinePrompt: input.hasMultilinePrompt,
    imageCount: input.imageCount,
    preparingImageCount: input.preparingImageCount,
    fileCount: input.fileCount,
    queuedAttachmentCount: input.queuedAttachmentCount,
  });

  const [state, setState] = useState<{
    readonly draftKey: string;
    readonly keepsStacked: boolean;
  }>(() => ({
    draftKey: input.draftKey,
    keepsStacked: wantsStacked,
  }));

  const currentlyStacked = state.draftKey === input.draftKey ? state.keepsStacked : false;
  const keepsStacked = nextKeepsStackedComposer({
    wantsStacked,
    currentlyStacked,
    prompt: input.prompt,
  });

  if (state.draftKey !== input.draftKey || state.keepsStacked !== keepsStacked) {
    setState({ draftKey: input.draftKey, keepsStacked });
  }

  return resolveCompactComposerMode({
    isMobileViewport: input.isMobileViewport,
    hasPendingUserInput: input.hasPendingUserInput,
    hasResumeCompactionTokens: input.hasResumeCompactionTokens,
    hasSubmissionError: input.hasSubmissionError,
    hasPendingKeys: input.hasPendingKeys,
    isNewConversation: input.isNewConversation,
    keepsStacked,
  });
}
