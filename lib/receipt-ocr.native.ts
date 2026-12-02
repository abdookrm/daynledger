import { Platform } from "react-native";
import { recognize } from "react-native-glyph-ocr";

import { getReceiptOcrOptions } from "./receipt-ocr-options";

export async function recognizeReceiptLines(uri: string): Promise<string[]> {
  const result = await recognize(uri, getReceiptOcrOptions(Platform.OS));
  const lines = result.blocks.flatMap((block) => block.lines.map((line) => line.text.trim())).filter(Boolean);
  return lines.length ? lines : result.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}
