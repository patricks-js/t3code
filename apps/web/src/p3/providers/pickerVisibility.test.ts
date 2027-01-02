import { describe, expect, it } from "vite-plus/test";

import { isP3ProviderInstancePickerVisible } from "./pickerVisibility";

describe("isP3ProviderInstancePickerVisible", () => {
  it("hides disabled providers regardless of installation or status", () => {
    for (const installed of [true, false]) {
      for (const status of ["ready", "warning", "error", "disabled"] as const) {
        expect(isP3ProviderInstancePickerVisible({ enabled: false, installed, status })).toBe(
          false,
        );
      }
    }
  });

  it("hides enabled providers that are not installed and failed their probe", () => {
    expect(
      isP3ProviderInstancePickerVisible({ enabled: true, installed: false, status: "error" }),
    ).toBe(false);
  });

  it("keeps installed enabled providers visible even when their status is error", () => {
    for (const status of ["ready", "warning", "error", "disabled"] as const) {
      expect(isP3ProviderInstancePickerVisible({ enabled: true, installed: true, status })).toBe(
        true,
      );
    }
  });

  it("keeps uninstalled enabled providers visible when they are not in an error state", () => {
    for (const status of ["ready", "warning", "disabled"] as const) {
      expect(isP3ProviderInstancePickerVisible({ enabled: true, installed: false, status })).toBe(
        true,
      );
    }
  });
});
