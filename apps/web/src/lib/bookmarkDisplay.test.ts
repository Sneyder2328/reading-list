import type { Bookmark } from "@reading-list/firebase";
import { describe, expect, it } from "vitest";

import {
  formatRelativeDate,
  getBookmarkDomain,
  getFaviconUrl,
  normalizeInputUrl,
} from "./bookmarkDisplay";

function makeTimestamp(iso: string) {
  const ms = Date.parse(iso);
  return { toMillis: () => ms } as Bookmark["createdAt"];
}

describe("bookmarkDisplay helpers", () => {
  it("extracts clean domain without www", () => {
    expect(getBookmarkDomain("https://www.github.com/facebook/react")).toBe(
      "github.com",
    );
    expect(getBookmarkDomain("https://dev.to/some-post")).toBe("dev.to");
  });

  it("returns stored favicon or falls back to domain favicon URL", () => {
    expect(
      getFaviconUrl("https://example.com", "https://example.com/icon.png"),
    ).toBe("https://example.com/icon.png");
    expect(getFaviconUrl("https://github.com/test")).toBe(
      "https://www.google.com/s2/favicons?domain=github.com&sz=64",
    );
  });

  it("formats relative dates for recent and older timestamps", () => {
    const now = Date.parse("2026-12-19T12:00:00.000Z");
    expect(
      formatRelativeDate(makeTimestamp("2026-12-19T08:00:00.000Z"), now),
    ).toBe("Today");
    expect(
      formatRelativeDate(makeTimestamp("2026-12-18T08:00:00.000Z"), now),
    ).toBe("Yesterday");
    expect(
      formatRelativeDate(makeTimestamp("2026-12-16T08:00:00.000Z"), now),
    ).toBe("3d ago");
    expect(
      formatRelativeDate(makeTimestamp("2025-02-14T08:00:00.000Z"), now),
    ).toBe("Feb 2025");
  });

  it("normalizes user-entered URLs and rejects invalid values", () => {
    expect(normalizeInputUrl("example.com/docs")).toBe(
      "https://example.com/docs",
    );
    expect(normalizeInputUrl("https://react.dev/learn")).toBe(
      "https://react.dev/learn",
    );
    expect(normalizeInputUrl("not a url")).toBeNull();
    expect(normalizeInputUrl("javascript:alert(1)")).toBeNull();
  });
});
