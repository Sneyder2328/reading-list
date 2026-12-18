import type { Bookmark } from "@reading-list/firebase";
import { describe, expect, it } from "vitest";

import {
  BACKUP_FORMAT_VERSION,
  parseBookmarksImport,
  serializeBookmarksExport,
} from "./backup";

function makeTimestamp(ms: number) {
  return {
    toMillis: () => ms,
  } as Bookmark["createdAt"];
}

describe("backup serialization and parsing", () => {
  it("round-trips active and archived bookmarks with tags and metadata", () => {
    const createdMs = Date.parse("2026-02-14T15:09:06.000Z");
    const archivedMs = Date.parse("2026-03-01T10:00:00.000Z");
    const exportedAt = new Date("2026-12-17T20:00:00.000Z");

    const bookmarks: Bookmark[] = [
      {
        id: "1",
        userId: "user-1",
        url: "https://example.com/active",
        normalizedUrl: "https://example.com/active",
        title: "Active Article",
        favicon: "https://example.com/favicon.ico",
        description: "Great read",
        tags: ["Dev", "Reading"],
        createdAt: makeTimestamp(createdMs),
        archivedAt: null,
      },
      {
        id: "2",
        userId: "user-1",
        url: "https://example.com/archived",
        normalizedUrl: "https://example.com/archived",
        title: "Archived Article",
        createdAt: makeTimestamp(createdMs),
        archivedAt: makeTimestamp(archivedMs),
      },
    ];

    const exported = serializeBookmarksExport(bookmarks, exportedAt);
    expect(exported.version).toBe(BACKUP_FORMAT_VERSION);
    expect(exported.exportedAt).toBe("2026-12-17T20:00:00.000Z");
    expect(exported.bookmarks).toHaveLength(2);

    const parsed = parseBookmarksImport(JSON.stringify(exported));
    expect(parsed.skippedInvalid).toBe(0);
    expect(parsed.items).toEqual([
      {
        url: "https://example.com/active",
        title: "Active Article",
        favicon: "https://example.com/favicon.ico",
        description: "Great read",
        tags: ["Dev", "Reading"],
        createdAt: createdMs,
        archivedAt: null,
      },
      {
        url: "https://example.com/archived",
        title: "Archived Article",
        favicon: undefined,
        description: undefined,
        tags: [],
        createdAt: createdMs,
        archivedAt: archivedMs,
      },
    ]);
  });

  it("skips non-http URLs and falls back to URL when title is missing", () => {
    const raw = JSON.stringify({
      version: 1,
      bookmarks: [
        { url: "chrome://settings", title: "Settings" },
        { url: "javascript:alert(1)", title: "Bad" },
        { url: "https://valid.dev/page" },
      ],
    });

    const parsed = parseBookmarksImport(raw);
    expect(parsed.skippedInvalid).toBe(2);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]).toMatchObject({
      url: "https://valid.dev/page",
      title: "https://valid.dev/page",
      archivedAt: null,
    });
  });

  it("throws descriptive errors for invalid JSON or unsupported version", () => {
    expect(() => parseBookmarksImport("{invalid")).toThrow("Invalid JSON file");
    expect(() =>
      parseBookmarksImport(JSON.stringify({ version: 2, bookmarks: [] })),
    ).toThrow("Unsupported backup format");
  });
});
