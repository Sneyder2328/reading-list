import { describe, expect, it } from "vitest";

import {
  buildImportPreview,
  extractChromeBookmarkFolders,
  isSupportedBookmarkUrl,
} from "./chromeBookmarks";

describe("isSupportedBookmarkUrl", () => {
  it("accepts http and https URLs", () => {
    expect(isSupportedBookmarkUrl("https://example.com/article")).toBe(true);
    expect(isSupportedBookmarkUrl("http://localhost:3000/test")).toBe(true);
  });

  it("rejects browser internal, javascript, empty, and malformed URLs", () => {
    expect(isSupportedBookmarkUrl("chrome://extensions")).toBe(false);
    expect(isSupportedBookmarkUrl("javascript:void(0)")).toBe(false);
    expect(isSupportedBookmarkUrl("file:///Users/test/file.html")).toBe(false);
    expect(isSupportedBookmarkUrl("")).toBe(false);
    expect(isSupportedBookmarkUrl(undefined)).toBe(false);
    expect(isSupportedBookmarkUrl("not a url")).toBe(false);
  });
});

describe("extractChromeBookmarkFolders", () => {
  it("extracts folders with valid bookmarks, builds paths, and assigns folder tags", () => {
    const tree: chrome.bookmarks.BookmarkTreeNode[] = [
      {
        id: "0",
        title: "",
        syncing: false,
        children: [
          {
            id: "1",
            title: "Bookmarks Bar",
            syncing: false,
            children: [
              {
                id: "10",
                title: "Example",
                url: "https://example.com/post/#section",
                dateAdded: 1700000000000,
                syncing: false,
              },
              {
                id: "11",
                title: "Chrome Settings",
                url: "chrome://settings",
                syncing: false,
              },
              {
                id: "2",
                title: "Dev",
                syncing: false,
                children: [
                  {
                    id: "20",
                    title: "",
                    url: "https://vitejs.dev/",
                    dateAdded: 1700000001000,
                    syncing: false,
                  },
                ],
              },
              {
                id: "3",
                title: "Empty Folder",
                syncing: false,
                children: [],
              },
            ],
          },
        ],
      },
    ];

    const folders = extractChromeBookmarkFolders(tree);

    expect(folders).toHaveLength(2);

    const devFolder = folders.find((folder) => folder.id === "2");
    expect(devFolder).toEqual({
      id: "2",
      name: "Dev",
      path: "Bookmarks Bar / Dev",
      bookmarks: [
        {
          chromeBookmarkId: "20",
          url: "https://vitejs.dev/",
          normalizedUrl: "https://vitejs.dev/",
          title: "https://vitejs.dev/",
          folderId: "2",
          folderName: "Dev",
          folderPath: "Bookmarks Bar / Dev",
          tags: ["Dev"],
          dateAdded: 1700000001000,
        },
      ],
    });

    const barFolder = folders.find((folder) => folder.id === "1");
    expect(barFolder?.bookmarks).toHaveLength(1);
    expect(barFolder?.bookmarks[0]).toMatchObject({
      chromeBookmarkId: "10",
      normalizedUrl: "https://example.com/post",
      tags: ["Bookmarks Bar"],
      dateAdded: 1700000000000,
    });
  });
});

describe("buildImportPreview", () => {
  it("deduplicates against existing URLs and duplicates across selected folders", () => {
    const folders = extractChromeBookmarkFolders([
      {
        id: "0",
        title: "",
        syncing: false,
        children: [
          {
            id: "1",
            title: "Reading",
            syncing: false,
            children: [
              {
                id: "10",
                title: "Already Saved",
                url: "https://saved.dev/guide/#top",
                syncing: false,
              },
              {
                id: "11",
                title: "New One",
                url: "https://new.dev/article/",
                syncing: false,
              },
            ],
          },
          {
            id: "2",
            title: "Work",
            syncing: false,
            children: [
              {
                id: "20",
                title: "Duplicate Inside Chrome",
                url: "https://new.dev/article#comments",
                syncing: false,
              },
              {
                id: "21",
                title: "Second New",
                url: "https://another.dev",
                syncing: false,
              },
            ],
          },
          {
            id: "3",
            title: "Unselected",
            syncing: false,
            children: [
              {
                id: "30",
                title: "Ignored",
                url: "https://ignored.dev",
                syncing: false,
              },
            ],
          },
        ],
      },
    ]);

    const preview = buildImportPreview(
      folders,
      new Set(["1", "2"]),
      new Set(["https://saved.dev/guide"]),
    );

    expect(preview.totalSelected).toBe(4);
    expect(preview.duplicateCount).toBe(2);
    expect(preview.newItems.map((item) => item.chromeBookmarkId)).toEqual([
      "11",
      "21",
    ]);
  });
});
