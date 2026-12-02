import { describe, expect, it } from "vitest";

import { getReceiptOcrOptions } from "../lib/receipt-ocr-options";

describe("receipt OCR platform options", () => {
  it("uses the Arabic Paddle pack and a higher-resolution detector on Android", () => {
    expect(getReceiptOcrOptions("android")).toMatchObject({
      languages: ["ar", "en"],
      engine: "paddle",
      paddlePack: "arabic",
      paddle: { detectorSide: 1280 },
      maxImageSide: 3000,
      recognitionLevel: "accurate",
      output: "lines",
    });
  });

  it("keeps the platform-native Vision engine on iOS", () => {
    expect(getReceiptOcrOptions("ios")).toMatchObject({
      languages: ["ar", "en"],
      engine: "auto",
      maxImageSide: 3000,
      output: "lines",
    });
  });
});
