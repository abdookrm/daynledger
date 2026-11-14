export function isTransientFirestoreError(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  return code === "unavailable" || code === "deadline-exceeded" || code === "resource-exhausted" || code === "internal" || code === "unknown";
}

const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function retryFirestoreWrite(operation: () => Promise<unknown>, pause: (milliseconds: number) => Promise<void> = wait) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error) {
      if (!isTransientFirestoreError(error) || attempt >= 2) throw error;
      await pause(500 * (2 ** attempt));
    }
  }
}
