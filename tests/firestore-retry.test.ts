import { describe, expect, it, vi } from "vitest";
import { isTransientFirestoreError, retryFirestoreWrite } from "../lib/firestore-retry";

describe("Firestore write retry policy", () => {
  it("retries transient failures with bounded backoff before succeeding", async () => {
    let attempts = 0;
    const delays: number[] = [];
    await retryFirestoreWrite(async () => {
      attempts += 1;
      if (attempts < 3) throw { code: "unavailable" };
    }, async (milliseconds) => { delays.push(milliseconds); });
    expect(attempts).toBe(3);
    expect(delays).toEqual([500, 1_000]);
  });

  it("does not retry a permanent rules denial", async () => {
    const operation = vi.fn(async () => { throw { code: "permission-denied" }; });
    const pause = vi.fn(async () => undefined);
    await expect(retryFirestoreWrite(operation, pause)).rejects.toMatchObject({ code: "permission-denied" });
    expect(operation).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
  });

  it("stops after the configured maximum attempts", async () => {
    const operation = vi.fn(async () => { throw { code: "deadline-exceeded" }; });
    const pause = vi.fn(async () => undefined);
    await expect(retryFirestoreWrite(operation, pause)).rejects.toMatchObject({ code: "deadline-exceeded" });
    expect(operation).toHaveBeenCalledTimes(3);
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it("classifies only transient Firestore errors for retry", () => {
    expect(isTransientFirestoreError({ code: "unavailable" })).toBe(true);
    expect(isTransientFirestoreError({ code: "permission-denied" })).toBe(false);
  });
});
