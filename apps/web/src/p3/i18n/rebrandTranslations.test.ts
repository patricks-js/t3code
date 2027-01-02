import { describe, expect, it } from "vite-plus/test";

import officialEn from "../../i18n/translations/en.json";
import officialPtBr from "../../i18n/translations/pt-BR.json";
import { mergeP3Translations, rebrandText, rebrandTranslations } from "./rebrandTranslations";
import p3En from "./translations/en.json";

describe("rebrandText", () => {
  it("rebrands generic T3 Code app-name occurrences across punctuation and CJK", () => {
    expect(rebrandText("Welcome to T3 Code")).toBe("Welcome to P3 Code");
    expect(rebrandText("T3 Code’s memory total")).toBe("P3 Code’s memory total");
    expect(rebrandText("T3 Code's log")).toBe("P3 Code's log");
    expect(rebrandText("T3 Codeを起動")).toBe("P3 Codeを起動");
    expect(rebrandText("在 T3 Code 中")).toBe("在 P3 Code 中");
  });

  it("preserves T3 Connect and t3.codes URLs", () => {
    expect(rebrandText("Link this environment to T3 Connect for a public URL.")).toBe(
      "Link this environment to T3 Connect for a public URL.",
    );
    expect(rebrandText("Download at https://t3.codes/download or app.t3.codes")).toBe(
      "Download at https://t3.codes/download or app.t3.codes",
    );
    expect(
      rebrandText("T3 Code is preparing this environment for secure access through T3 Connect."),
    ).toBe("P3 Code is preparing this environment for secure access through T3 Connect.");
  });
});

describe("rebrandTranslations", () => {
  it("rebrands nested GT message arrays, plural branches, and JSX nodes while preserving metadata", () => {
    const input = {
      plain: "Welcome to T3 Code",
      interpolated: ["T3 Code on ", ["host"], " did not answer"],
      jsx: [
        "All your tools came to ",
        { t: "T3 Code", i: 1, c: ["in T3 Code."] },
        { i: 2, v: "v" },
      ],
      plural: [
        [
          "count",
          "plural",
          {
            one: [["count"], " window in T3 Code"],
            other: [["count"], " windows in T3 Code"],
          },
        ],
      ],
      untouched: "Sign in to T3 Connect",
    };

    const result = rebrandTranslations(input);

    expect(result.plain).toBe("Welcome to P3 Code");
    expect(result.interpolated).toEqual(["P3 Code on ", ["host"], " did not answer"]);
    expect(result.jsx).toEqual([
      "All your tools came to ",
      { t: "T3 Code", i: 1, c: ["in P3 Code."] },
      { i: 2, v: "v" },
    ]);
    expect(result.plural).toEqual([
      [
        "count",
        "plural",
        {
          one: [["count"], " window in P3 Code"],
          other: [["count"], " windows in P3 Code"],
        },
      ],
    ]);
    expect(result.untouched).toBe("Sign in to T3 Connect");
  });

  it("rebrands official English and translated catalogs on the welcome screen", () => {
    const rebrandedEn = rebrandTranslations(officialEn as Record<string, unknown>);
    const rebrandedPtBr = rebrandTranslations(officialPtBr as Record<string, unknown>);

    expect(rebrandedEn["edf393ff951b533a"]).toBe("Welcome to P3 Code");
    expect(rebrandedPtBr["edf393ff951b533a"]).toBe("Boas-vindas ao P3 Code");
    expect(rebrandedEn["b4dc01021faf4127"]).toBe(
      "Link this environment to T3 Connect for a public URL.",
    );
  });
});

describe("mergeP3Translations", () => {
  it("rebrands official entries while preserving p3/release messages that refer to upstream T3 Code", () => {
    const merged = mergeP3Translations(
      officialEn as Record<string, unknown>,
      p3En as Record<string, unknown>,
    );

    expect(merged["edf393ff951b533a"]).toBe("Welcome to P3 Code");
    expect(merged["f5f27d925af48956"]).toEqual(["T3 Code ", { i: 1, v: "v" }, " is out"]);
    expect(merged["aa87a01461fbb003"]).toEqual(["Conflict merging T3 Code ", { i: 1, v: "v" }]);
    expect(merged["61995ed97d1654fd"]).toEqual([
      "T3 Code ",
      { i: 1, v: "v" },
      " failed the checks",
    ]);
    expect(merged["d870012e96aa8c62"]).toEqual(p3En["d870012e96aa8c62"]);
  });
});
