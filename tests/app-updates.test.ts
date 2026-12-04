import { describe, expect, it } from "vitest";

import { isVersionNewer, releaseNotesAsText } from "../lib/app-updates";

describe("GitHub app update helpers", () => {
  it("compares numeric version components rather than string order", () => {
    expect(isVersionNewer("v1.10.0", "1.9.9")).toBe(true);
    expect(isVersionNewer("1.2.0", "1.2.1")).toBe(false);
  });

  it("normalizes missing version components and ignores a v prefix", () => {
    expect(isVersionNewer("v1.2", "1.2.0")).toBe(false);
    expect(isVersionNewer("1.2.1", "v1.2")).toBe(true);
  });

  it("treats a stable release as newer than its prerelease", () => {
    expect(isVersionNewer("1.3.0", "1.3.0-rc.2")).toBe(true);
    expect(isVersionNewer("1.3.0-beta.2", "1.3.0")).toBe(false);
  });

  it("rejects equal or malformed versions", () => {
    expect(isVersionNewer("v1.1.0", "1.1.0")).toBe(false);
    expect(isVersionNewer("release-latest", "1.1.0")).toBe(false);
  });

  it("converts common release Markdown to readable plain text", () => {
    expect(releaseNotesAsText("## What's new\n- **Updated** app\n- [Read more](https://example.com)"))
      .toBe("What's new\n• Updated app\n• Read more — https://example.com");
  });
});
