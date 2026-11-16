import { recognize } from "react-native-glyph-ocr";

export async function recognizeReceiptLines(uri: string): Promise<string[]> {
  const result = await recognize(uri, {
    languages: ["ar", "en"],
    engine: "auto",
    readingOrder: "rows",
    output: "lines",
    maxImageSide: 2400,
    recognitionLevel: "accurate",
  });
  const lines = result.blocks.flatMap((block) => block.lines.map((line) => line.text.trim())).filter(Boolean);
  return lines.length ? lines : result.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}
