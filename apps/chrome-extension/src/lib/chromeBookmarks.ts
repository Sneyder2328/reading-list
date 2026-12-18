import { normalizeBookmarkUrl } from "@reading-list/firebase";

export interface ChromeBookmarkEntry {
  chromeBookmarkId: string;
  url: string;
  normalizedUrl: string;
  title: string;
  folderId: string;
  folderName: string;
  folderPath: string;
  tags: string[];
  dateAdded?: number;
}

export interface ChromeBookmarkFolder {
  id: string;
  name: string;
  path: string;
  bookmarks: ChromeBookmarkEntry[];
}

export interface ImportPreviewSummary {
  totalSelected: number;
  newItems: ChromeBookmarkEntry[];
  duplicateCount: number;
}

export function isSupportedBookmarkUrl(url?: string): url is string {
  if (!url) {
    return false;
  }

  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function extractChromeBookmarkFolders(
  tree: chrome.bookmarks.BookmarkTreeNode[],
): ChromeBookmarkFolder[] {
  const folders: ChromeBookmarkFolder[] = [];

  const visit = (
    node: chrome.bookmarks.BookmarkTreeNode,
    ancestors: string[],
  ) => {
    if (!node.children) {
      return;
    }

    const trimmedTitle = node.title.trim();
    const nextAncestors =
      trimmedTitle.length > 0 ? [...ancestors, trimmedTitle] : ancestors;
    const folderName = trimmedTitle || "Bookmarks";
    const folderPath =
      nextAncestors.length > 0 ? nextAncestors.join(" / ") : folderName;

    const directBookmarks: ChromeBookmarkEntry[] = [];

    for (const child of node.children) {
      if (child.children) {
        visit(child, nextAncestors);
        continue;
      }

      if (!isSupportedBookmarkUrl(child.url)) {
        continue;
      }

      const normalizedUrl = normalizeBookmarkUrl(child.url);
      directBookmarks.push({
        chromeBookmarkId: child.id,
        url: child.url,
        normalizedUrl,
        title: child.title.trim() || child.url,
        folderId: node.id,
        folderName,
        folderPath,
        tags: [folderName],
        dateAdded: child.dateAdded,
      });
    }

    if (directBookmarks.length > 0) {
      folders.push({
        id: node.id,
        name: folderName,
        path: folderPath,
        bookmarks: directBookmarks,
      });
    }
  };

  for (const root of tree) {
    visit(root, []);
  }

  return folders;
}

export function buildImportPreview(
  folders: ChromeBookmarkFolder[],
  selectedFolderIds: Set<string>,
  existingNormalizedUrls: Set<string>,
): ImportPreviewSummary {
  const seen = new Set<string>(existingNormalizedUrls);
  const newItems: ChromeBookmarkEntry[] = [];
  let totalSelected = 0;
  let duplicateCount = 0;

  for (const folder of folders) {
    if (!selectedFolderIds.has(folder.id)) {
      continue;
    }

    for (const entry of folder.bookmarks) {
      totalSelected += 1;
      if (seen.has(entry.normalizedUrl)) {
        duplicateCount += 1;
        continue;
      }

      seen.add(entry.normalizedUrl);
      newItems.push(entry);
    }
  }

  return {
    totalSelected,
    newItems,
    duplicateCount,
  };
}
