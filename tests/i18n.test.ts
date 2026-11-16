import { describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn().mockResolvedValue(null), setItem: vi.fn().mockResolvedValue(undefined) },
}));

import { translateText } from "../lib/i18n";

describe("Arabic and English interface copy", () => {
  it("keeps Arabic source text and translates the main navigation", () => {
    expect(translateText("ar", "سجل الديون")).toBe("سجل الديون");
    expect(translateText("en", "سجل الديون")).toBe("Debt Ledger");
  });

  it("translates sync status and visible fragments on the person history screen", () => {
    expect(translateText("en", "جارٍ التحقق من الحساب واستعادة السجل…")).toBe("Checking account and restoring ledger…");
    expect(translateText("en", "على حساب ")).toBe("Account ");
    expect(translateText("en", "عُدلت ")).toBe("Edited ");
    expect(translateText("en", "المزامنة عبر Google وFirestore")).toBe("Google and Firestore sync");
  });

  it("translates interpolated text and nested field labels", () => {
    expect(translateText("en", "تحديد كمسدد · 1,250")).toBe("Settle · 1,250");
    expect(translateText("en", "تاريخ «تاريخ الحركة» غير صالح.")).toBe("The date for “Entry date” is invalid.");
  });
});
