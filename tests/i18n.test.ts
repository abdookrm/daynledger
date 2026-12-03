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

  it("translates local storage status and visible fragments on the person history screen", () => {
    expect(translateText("en", "الحفظ على هذا الجهاز مفعّل")).toBe("On-device storage is enabled");
    expect(translateText("en", "على حساب ")).toBe("Account ");
    expect(translateText("en", "عُدلت ")).toBe("Edited ");
    expect(translateText("en", "يُفحص تكرار رقم العملية ضمن سجل هذا الجهاز فقط؛ لا يوجد تحقق بين الأجهزة.")).toContain("only against this device's ledger");
  });

  it("translates interpolated text and nested field labels", () => {
    expect(translateText("en", "تحديد كمسدد · 1,250")).toBe("Settle · 1,250");
    expect(translateText("en", "تاريخ «تاريخ الحركة» غير صالح.")).toBe("The date for “Entry date” is invalid.");
  });

  it("explains weekly backup destinations and best-effort scheduling in English", () => {
    expect(translateText("en", "النسخ الأسبوعي التلقائي")).toBe("Automatic weekly backups");
    expect(translateText("en", "آخر نسخة محلية: {date}", { date: "Dec 3" })).toBe("Last local backup: Dec 3");
    expect(translateText("en", "مهام الخلفية خاضعة لسياسات الهاتف؛ قد يؤخرها النظام، لذلك لا يوجد ضمان ليوم أو ساعة محددين. عند فتح التطبيق يحاول تنفيذ النسخة المستحقة أيضاً.")).toContain("not guaranteed");
  });
});
