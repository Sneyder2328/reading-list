import type { Bookmark } from "@reading-list/firebase";

export const DEFAULT_TAG_SUGGESTIONS = [
  "Web",
  "Backend",
  "AI",
  "Finance",
  "Tools",
  "Courses",
  "Android",
  "Books",
  "Movies",
  "Languages",
  "Productivity",
  "Misc",
] as const;

export function getBookmarkDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function getFaviconUrl(
  url: string,
  storedFavicon?: string,
): string | null {
  if (storedFavicon) {
    try {
      const parsed = new URL(storedFavicon);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return storedFavicon;
      }
    } catch {
      // Ignore invalid stored favicon and fall back to domain favicon service.
    }
  }

  try {
    const hostname = new URL(url).hostname;
    if (!hostname) {
      return null;
    }
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
  } catch {
    return null;
  }
}

export function formatRelativeDate(
  timestamp: Bookmark["createdAt"] | null | undefined,
  nowMs = Date.now(),
): string {
  if (!timestamp || typeof timestamp.toMillis !== "function") {
    return "";
  }

  const targetMs = timestamp.toMillis();
  const diffMs = nowMs - targetMs;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return "Today";
  }
  if (diffDays === 1) {
    return "Yesterday";
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  if (diffDays < 30) {
    return `${Math.floor(diffDays / 7)}w ago`;
  }

  const date = new Date(targetMs);
  const nowYear = new Date(nowMs).getFullYear();
  if (date.getFullYear() === nowYear) {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

export function normalizeInputUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname.includes(".") && parsed.hostname !== "localhost") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
