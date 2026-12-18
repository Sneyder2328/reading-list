import type { Bookmark, ImportBookmarkItem } from "@reading-list/firebase";
import { z } from "zod";

export const BACKUP_FORMAT_VERSION = 1;

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseTimestampToMillis(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const timestampValueSchema = z.union([z.string(), z.number()]);

export const bookmarkBackupItemSchema = z.object({
  url: z.string().trim().min(1),
  title: z.string().optional(),
  favicon: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  createdAt: timestampValueSchema.nullable().optional(),
  archivedAt: timestampValueSchema.nullable().optional(),
});

export const readingListBackupSchema = z.object({
  version: z.literal(BACKUP_FORMAT_VERSION),
  exportedAt: z.string().optional(),
  bookmarks: z.array(bookmarkBackupItemSchema),
});

export interface BookmarkBackupItem {
  url: string;
  title: string;
  favicon?: string | null;
  description?: string | null;
  tags: string[];
  createdAt: string;
  archivedAt: string | null;
}

export interface ReadingListBackup {
  version: typeof BACKUP_FORMAT_VERSION;
  exportedAt: string;
  bookmarks: BookmarkBackupItem[];
}

export interface ParsedBackupImport {
  items: ImportBookmarkItem[];
  skippedInvalid: number;
}

export function serializeBookmarksExport(
  bookmarks: Bookmark[],
  exportedAt = new Date(),
): ReadingListBackup {
  return {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: exportedAt.toISOString(),
    bookmarks: bookmarks.map((bookmark) => ({
      url: bookmark.url,
      title: bookmark.title,
      ...(bookmark.favicon ? { favicon: bookmark.favicon } : {}),
      ...(bookmark.description ? { description: bookmark.description } : {}),
      tags: bookmark.tags ?? [],
      createdAt: new Date(bookmark.createdAt.toMillis()).toISOString(),
      archivedAt: bookmark.archivedAt
        ? new Date(bookmark.archivedAt.toMillis()).toISOString()
        : null,
    })),
  };
}

export function parseBookmarksImport(rawText: string): ParsedBackupImport {
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON file");
  }

  const parsed = readingListBackupSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error(
      "Unsupported backup format. Expected a Reading List v1 JSON export.",
    );
  }

  const items: ImportBookmarkItem[] = [];
  let skippedInvalid = 0;

  for (const entry of parsed.data.bookmarks) {
    if (!isHttpUrl(entry.url)) {
      skippedInvalid += 1;
      continue;
    }

    const createdAt = parseTimestampToMillis(entry.createdAt) ?? undefined;
    const archivedAt = parseTimestampToMillis(entry.archivedAt);

    items.push({
      url: entry.url,
      title: entry.title?.trim() || entry.url,
      favicon: entry.favicon ?? undefined,
      description: entry.description ?? undefined,
      tags: entry.tags,
      createdAt,
      archivedAt,
    });
  }

  return { items, skippedInvalid };
}

export function downloadBackupFile(backup: ReadingListBackup): void {
  const dateStamp = backup.exportedAt.slice(0, 10);
  const filename = `reading-list-backup-${dateStamp}.json`;
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
