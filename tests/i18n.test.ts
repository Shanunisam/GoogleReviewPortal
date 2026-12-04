import { describe, expect, it } from "vitest";
import { STRINGS, t } from "@/lib/i18n";

describe("customer strings", () => {
  it("has the same keys in English and Malayalam", () => {
    expect(Object.keys(STRINGS.ml).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });

  it("has no empty values", () => {
    for (const lang of ["en", "ml"] as const) {
      for (const [k, v] of Object.entries(STRINGS[lang])) expect(v, `${lang}.${k}`).not.toBe("");
    }
  });

  it("uses the PRD copy in English", () => {
    expect(t("en", "heading")).toBe("How was your experience?");
    expect(t("en", "copyAndContinue")).toBe("Copy review and continue to Google");
    expect(t("en", "sharePrivately")).toBe("Share feedback privately");
    expect(t("en", "writeGoogle")).toBe("Write a Google review");
  });

  it("fills placeholders", () => {
    expect(t("en", "sharedWith", { business: "Cafe" })).toContain("Cafe");
  });
});
