export type AppRelease = {
  tagName: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string | null;
};

type GitHubReleaseResponse = {
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  draft?: unknown;
  prerelease?: unknown;
};

const GITHUB_RELEASES_API = "https://api.github.com/repos/abdookrm/daynledger/releases";
const GITHUB_WEB_URL = "https://github.com/abdookrm/daynledger/releases";

function toRelease(data: GitHubReleaseResponse): AppRelease {
  if (typeof data.tag_name !== "string" || !data.tag_name.trim()) {
    throw new Error("GitHub release did not include a version tag.");
  }
  const tagName = data.tag_name.trim();
  const htmlUrl = typeof data.html_url === "string" && data.html_url.startsWith("https://github.com/")
    ? data.html_url
    : `${GITHUB_WEB_URL}/tag/${encodeURIComponent(tagName)}`;
  return {
    tagName,
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : tagName,
    body: typeof data.body === "string" ? data.body : "",
    htmlUrl,
    publishedAt: typeof data.published_at === "string" ? data.published_at : null,
  };
}

async function fetchRelease(url: string): Promise<AppRelease | null> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub releases request failed (${response.status}).`);
  const data = await response.json() as GitHubReleaseResponse;
  if (data.draft === true || data.prerelease === true) return null;
  return toRelease(data);
}

export function fetchLatestAppRelease(): Promise<AppRelease | null> {
  return fetchRelease(`${GITHUB_RELEASES_API}/latest`);
}

export function fetchAppReleaseForVersion(version: string): Promise<AppRelease | null> {
  const tag = version.startsWith("v") ? version : `v${version}`;
  return fetchRelease(`${GITHUB_RELEASES_API}/tags/${encodeURIComponent(tag)}`);
}

type ParsedVersion = { parts: number[]; prerelease: string | null };

function parseVersion(version: string): ParsedVersion | null {
  const match = version.trim().replace(/^v/i, "").match(/^(\d+(?:\.\d+){0,3})(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  const parts = match[1].split(".").map(Number);
  if (parts.some((part) => !Number.isSafeInteger(part) || part < 0)) return null;
  return { parts, prerelease: match[2] ?? null };
}

export function isVersionNewer(candidate: string, current: string): boolean {
  const next = parseVersion(candidate);
  const installed = parseVersion(current);
  if (!next || !installed) return false;
  const length = Math.max(next.parts.length, installed.parts.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (next.parts[index] ?? 0) - (installed.parts[index] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  if (next.prerelease === installed.prerelease) return false;
  if (next.prerelease === null) return true;
  if (installed.prerelease === null) return false;
  return next.prerelease.localeCompare(installed.prerelease, undefined, { numeric: true }) > 0;
}

export function releaseNotesAsText(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, "\n")
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/^```[^\n]*\n?|```$/g, "").trim())
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 — $2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/^\s*>\s?/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .trim();
}
