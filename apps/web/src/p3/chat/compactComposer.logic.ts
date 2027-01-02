export interface CompactComposerStackInput {
  readonly hasMultilinePrompt: boolean;
  readonly imageCount: number;
  readonly preparingImageCount: number;
  readonly fileCount: number;
  readonly queuedAttachmentCount: number;
}

export interface CompactComposerModeInput {
  readonly isMobileViewport: boolean;
  readonly hasPendingUserInput: boolean;
  readonly hasResumeCompactionTokens: boolean;
  readonly hasSubmissionError: boolean;
  readonly hasPendingKeys: boolean;
  readonly isNewConversation: boolean;
  readonly keepsStacked: boolean;
}

export type CompactComposerMode = "inline" | "stacked" | undefined;

/**
 * Stack the editor above the action row as soon as the prompt spans multiple
 * lines or any attachment is present (including images still compressing, so
 * the surface does not jump twice on paste).
 */
export function shouldStackComposer(input: CompactComposerStackInput): boolean {
  return (
    input.hasMultilinePrompt ||
    input.imageCount > 0 ||
    input.preparingImageCount > 0 ||
    input.fileCount > 0 ||
    input.queuedAttachmentCount > 0
  );
}

/**
 * Stay stacked until the prompt is cleared: unstacking while text is present
 * widens the editor and can unwrap the prompt back to one line, oscillating.
 */
export function nextKeepsStackedComposer(input: {
  readonly wantsStacked: boolean;
  readonly currentlyStacked: boolean;
  readonly prompt: string;
}): boolean {
  if (input.wantsStacked) return true;
  if (input.currentlyStacked && input.prompt !== "") return true;
  return false;
}

export function resolveCompactComposerMode(input: CompactComposerModeInput): CompactComposerMode {
  if (
    input.isMobileViewport ||
    input.hasPendingUserInput ||
    input.hasResumeCompactionTokens ||
    input.hasSubmissionError ||
    input.hasPendingKeys
  ) {
    return undefined;
  }
  return input.isNewConversation || input.keepsStacked ? "stacked" : "inline";
}
