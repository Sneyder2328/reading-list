import { useCallback, useEffect, useMemo, useState } from "react";

import {
  buildImportPreview,
  type ChromeBookmarkFolder,
  extractChromeBookmarkFolders,
} from "@/lib/chromeBookmarks";
import type { ImportBookmarkItem } from "@/lib/firebase";

interface ExtensionUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface ImportResponseSummary {
  imported: number;
  skippedDuplicates: number;
  failed: number;
  deletedFromChrome: number;
  chromeDeleteFailed: number;
}

export function Options() {
  const [user, setUser] = useState<ExtensionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [folders, setFolders] = useState<ChromeBookmarkFolder[]>([]);
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(
    new Set(),
  );
  const [existingUrls, setExistingUrls] = useState<Set<string>>(new Set());
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);
  const [bookmarksError, setBookmarksError] = useState<string | null>(null);

  const [deleteFromChrome, setDeleteFromChrome] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] =
    useState<ImportResponseSummary | null>(null);

  const loadImportData = useCallback(async () => {
    try {
      setLoadingBookmarks(true);
      setBookmarksError(null);

      const [tree, existingResponse] = await Promise.all([
        chrome.bookmarks.getTree(),
        chrome.runtime.sendMessage({ type: "GET_EXISTING_URLS" }),
      ]);

      if (!existingResponse?.ok) {
        throw new Error(
          existingResponse?.error ?? "Failed to fetch existing bookmarks",
        );
      }

      const extractedFolders = extractChromeBookmarkFolders(tree);
      const urls = Array.isArray(existingResponse.payload)
        ? (existingResponse.payload as string[])
        : [];

      setFolders(extractedFolders);
      setExistingUrls(new Set(urls));
      setSelectedFolderIds((previous) => {
        if (previous.size === 0) {
          return new Set(extractedFolders.map((folder) => folder.id));
        }
        const validIds = new Set(extractedFolders.map((folder) => folder.id));
        const kept = new Set<string>();
        for (const id of previous) {
          if (validIds.has(id)) {
            kept.add(id);
          }
        }
        return kept;
      });
    } catch (loadError) {
      setBookmarksError(
        loadError instanceof Error
          ? loadError.message
          : "Failed to load Chrome bookmarks",
      );
    } finally {
      setLoadingBookmarks(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await chrome.runtime.sendMessage({
        type: "GET_POPUP_STATE",
      });
      if (!response?.ok) {
        throw new Error(response?.error ?? "Failed to read extension state");
      }
      const nextUser = (response.payload?.user as ExtensionUser | null) ?? null;
      setUser(nextUser);
      if (nextUser) {
        await loadImportData();
      } else {
        setFolders([]);
        setSelectedFolderIds(new Set());
        setExistingUrls(new Set());
      }
    } catch (refreshError) {
      setError(
        refreshError instanceof Error ? refreshError.message : "Unknown error",
      );
    } finally {
      setLoading(false);
    }
  }, [loadImportData]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const preview = useMemo(
    () => buildImportPreview(folders, selectedFolderIds, existingUrls),
    [folders, selectedFolderIds, existingUrls],
  );

  const toggleFolder = (folderId: string) => {
    setSelectedFolderIds((previous) => {
      const next = new Set(previous);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const handleImport = async () => {
    if (preview.newItems.length === 0) {
      return;
    }

    try {
      setImporting(true);
      setBookmarksError(null);
      setImportSummary(null);

      const items: ImportBookmarkItem[] = preview.newItems.map((entry) => ({
        chromeBookmarkId: entry.chromeBookmarkId,
        url: entry.url,
        title: entry.title,
        tags: entry.tags,
        createdAt: entry.dateAdded,
      }));

      const response = await chrome.runtime.sendMessage({
        type: "IMPORT_BOOKMARKS",
        items,
        deleteFromChrome,
      });

      if (!response?.ok) {
        throw new Error(response?.error ?? "Failed to import bookmarks");
      }

      const summary = response.payload as ImportResponseSummary;
      setImportSummary({
        ...summary,
        skippedDuplicates: summary.skippedDuplicates + preview.duplicateCount,
      });

      await loadImportData();
    } catch (importError) {
      setBookmarksError(
        importError instanceof Error
          ? importError.message
          : "Failed to import bookmarks",
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">
          Reading List Extension Settings
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Manage your account, import bookmarks from Chrome, and open the web
          app dashboard.
        </p>
      </header>

      {loading ? (
        <p className="text-sm text-zinc-400">Loading account...</p>
      ) : null}

      {error ? (
        <p className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {!loading ? (
        <section className="rounded-xl border border-zinc-700 bg-zinc-900 p-4">
          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-zinc-200">
                Signed in as{" "}
                <strong>
                  {user.email ?? user.displayName ?? "Unknown user"}
                </strong>
              </p>
              <div className="flex items-center gap-2">
                <button
                  className="rounded-md bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 hover:bg-zinc-700"
                  onClick={async () => {
                    await chrome.runtime.sendMessage({ type: "OPEN_WEB_APP" });
                  }}
                  type="button"
                >
                  Open Reading List
                </button>
                <button
                  className="rounded-md bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 hover:bg-zinc-700"
                  onClick={async () => {
                    await chrome.runtime.sendMessage({ type: "SIGN_OUT" });
                    setImportSummary(null);
                    await refresh();
                  }}
                  type="button"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-zinc-200">
                You are currently signed out. Sign in from the extension popup
                to sync and import Chrome bookmarks.
              </p>
              <button
                className="rounded-md bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-400"
                onClick={async () => {
                  await chrome.runtime.sendMessage({
                    type: "OPEN_WEB_APP",
                    path: "/login",
                  });
                }}
                type="button"
              >
                Open Web Login
              </button>
            </div>
          )}
        </section>
      ) : null}

      {!loading && user ? (
        <section className="space-y-4 rounded-xl border border-zinc-700 bg-zinc-900 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-100">
                Import Chrome Bookmarks
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Choose the Chrome folders you want to import. Each folder name
                will be saved as a tag on the imported items.
              </p>
            </div>
            <button
              className="rounded-md bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
              disabled={loadingBookmarks || importing}
              onClick={() => {
                void loadImportData();
              }}
              type="button"
            >
              {loadingBookmarks ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {bookmarksError ? (
            <p className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              {bookmarksError}
            </p>
          ) : null}

          {importSummary ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
              <p className="font-medium">Import finished</p>
              <ul className="mt-1 space-y-0.5 text-xs text-emerald-100/90">
                <li>Imported: {importSummary.imported}</li>
                <li>Skipped duplicates: {importSummary.skippedDuplicates}</li>
                {importSummary.failed > 0 ? (
                  <li className="text-red-300">
                    Failed: {importSummary.failed}
                  </li>
                ) : null}
                {importSummary.deletedFromChrome > 0 ? (
                  <li>
                    Removed from Chrome: {importSummary.deletedFromChrome}
                  </li>
                ) : null}
                {importSummary.chromeDeleteFailed > 0 ? (
                  <li className="text-amber-300">
                    Could not remove from Chrome:{" "}
                    {importSummary.chromeDeleteFailed}
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {loadingBookmarks && folders.length === 0 ? (
            <p className="text-sm text-zinc-400">
              Scanning Chrome bookmarks...
            </p>
          ) : null}

          {!loadingBookmarks && folders.length === 0 ? (
            <p className="text-sm text-zinc-400">
              No HTTP/HTTPS bookmarks found in Chrome.
            </p>
          ) : null}

          {folders.length > 0 ? (
            <>
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  {selectedFolderIds.size} of {folders.length} folders selected
                </span>
                <div className="flex gap-2">
                  <button
                    className="text-blue-400 hover:text-blue-300 hover:underline"
                    disabled={importing}
                    onClick={() => {
                      setSelectedFolderIds(
                        new Set(folders.map((folder) => folder.id)),
                      );
                    }}
                    type="button"
                  >
                    Select all
                  </button>
                  <span>·</span>
                  <button
                    className="text-zinc-400 hover:text-zinc-200 hover:underline"
                    disabled={importing}
                    onClick={() => {
                      setSelectedFolderIds(new Set());
                    }}
                    type="button"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
                {folders.map((folder) => {
                  const checked = selectedFolderIds.has(folder.id);
                  return (
                    <label
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-900"
                      key={folder.id}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          checked={checked}
                          className="h-4 w-4 rounded border-zinc-600 bg-zinc-900 text-blue-500"
                          disabled={importing}
                          onChange={() => toggleFolder(folder.id)}
                          type="checkbox"
                        />
                        <span className="truncate text-zinc-200">
                          {folder.path}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs">
                        <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-blue-300">
                          #{folder.name}
                        </span>
                        <span className="text-zinc-400">
                          {folder.bookmarks.length}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-center">
                <div>
                  <p className="text-xs text-zinc-400">Selected</p>
                  <p className="mt-0.5 text-lg font-semibold text-zinc-100">
                    {preview.totalSelected}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">New to import</p>
                  <p className="mt-0.5 text-lg font-semibold text-emerald-400">
                    {preview.newItems.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Duplicates skipped</p>
                  <p className="mt-0.5 text-lg font-semibold text-zinc-400">
                    {preview.duplicateCount}
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-zinc-300">
                <input
                  checked={deleteFromChrome}
                  className="mt-0.5 h-4 w-4 rounded border-zinc-600 bg-zinc-900 text-amber-500"
                  disabled={importing}
                  onChange={(event) =>
                    setDeleteFromChrome(event.target.checked)
                  }
                  type="checkbox"
                />
                <span>
                  <span className="font-medium text-amber-200">
                    Delete imported bookmarks from Chrome after import
                  </span>
                  <span className="mt-0.5 block text-zinc-400">
                    Only bookmarks confirmed as saved in Reading List will be
                    removed from Chrome. Existing duplicates remain untouched.
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-end">
                <button
                  className="rounded-md bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={importing || preview.newItems.length === 0}
                  onClick={() => {
                    void handleImport();
                  }}
                  type="button"
                >
                  {importing
                    ? "Importing bookmarks..."
                    : `Import ${preview.newItems.length} ${
                        preview.newItems.length === 1 ? "bookmark" : "bookmarks"
                      }`}
                </button>
              </div>
            </>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
