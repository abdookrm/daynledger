import type { OneShotOptions } from "react-native-glyph-ocr";

const sharedOptions: OneShotOptions = {
  languages: ["ar", "en"],
  readingOrder: "rows",
  output: "lines",
  maxImageSide: 3000,
  recognitionLevel: "accurate",
};

export function getReceiptOcrOptions(platform: string): OneShotOptions {
  if (platform === "android") {
    return {
      ...sharedOptions,
      engine: "paddle",
      paddlePack: "arabic",
      paddle: { detectorSide: 1280 },
    };
  }

  return { ...sharedOptions, engine: "auto" };
}
