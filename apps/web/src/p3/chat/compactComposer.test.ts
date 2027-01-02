import { describe, expect, it } from "vite-plus/test";

import {
  nextKeepsStackedComposer,
  resolveCompactComposerMode,
  shouldStackComposer,
} from "./compactComposer.logic";

describe("shouldStackComposer", () => {
  const empty = {
    hasMultilinePrompt: false,
    imageCount: 0,
    preparingImageCount: 0,
    fileCount: 0,
    queuedAttachmentCount: 0,
  };

  it("stays inline for a single-line prompt with no attachments", () => {
    expect(shouldStackComposer(empty)).toBe(false);
  });

  it("stacks on a multiline or wrapped prompt", () => {
    expect(shouldStackComposer({ ...empty, hasMultilinePrompt: true })).toBe(true);
  });

  it("stacks when an image or preparing image is attached", () => {
    expect(shouldStackComposer({ ...empty, imageCount: 1 })).toBe(true);
    expect(shouldStackComposer({ ...empty, preparingImageCount: 1 })).toBe(true);
  });

  it("stacks when a file or queued attachment is present", () => {
    expect(shouldStackComposer({ ...empty, fileCount: 1 })).toBe(true);
    expect(shouldStackComposer({ ...empty, queuedAttachmentCount: 1 })).toBe(true);
  });
});

describe("nextKeepsStackedComposer", () => {
  it("enters stacked when requested", () => {
    expect(
      nextKeepsStackedComposer({
        wantsStacked: true,
        currentlyStacked: false,
        prompt: "line 1\nline 2",
      }),
    ).toBe(true);
  });

  it("stays stacked while prompt text remains to avoid width oscillation", () => {
    expect(
      nextKeepsStackedComposer({
        wantsStacked: false,
        currentlyStacked: true,
        prompt: "still typing",
      }),
    ).toBe(true);
  });

  it("returns to inline once the prompt is cleared and nothing requires stacking", () => {
    expect(
      nextKeepsStackedComposer({
        wantsStacked: false,
        currentlyStacked: true,
        prompt: "",
      }),
    ).toBe(false);
  });
});

describe("resolveCompactComposerMode", () => {
  const activeConversation = {
    isMobileViewport: false,
    hasPendingUserInput: false,
    hasResumeCompactionTokens: false,
    hasSubmissionError: false,
    hasPendingKeys: false,
    isNewConversation: false,
    keepsStacked: false,
  };

  it("uses inline mode in an active conversation with a single-line prompt", () => {
    expect(resolveCompactComposerMode(activeConversation)).toBe("inline");
  });

  it("uses stacked mode on a new/empty conversation", () => {
    expect(resolveCompactComposerMode({ ...activeConversation, isNewConversation: true })).toBe(
      "stacked",
    );
  });

  it("uses stacked mode in an active conversation when stacked is latched", () => {
    expect(resolveCompactComposerMode({ ...activeConversation, keepsStacked: true })).toBe(
      "stacked",
    );
  });

  it("disables compact mode on mobile or when special composer banners/panels are active", () => {
    expect(
      resolveCompactComposerMode({ ...activeConversation, isMobileViewport: true }),
    ).toBeUndefined();
    expect(
      resolveCompactComposerMode({ ...activeConversation, hasPendingUserInput: true }),
    ).toBeUndefined();
    expect(
      resolveCompactComposerMode({ ...activeConversation, hasResumeCompactionTokens: true }),
    ).toBeUndefined();
    expect(
      resolveCompactComposerMode({ ...activeConversation, hasSubmissionError: true }),
    ).toBeUndefined();
    expect(
      resolveCompactComposerMode({ ...activeConversation, hasPendingKeys: true }),
    ).toBeUndefined();
  });
});
