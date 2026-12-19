import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Folder,
  FolderDown,
  Keyboard,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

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

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [folders, setFolders] = useState<ChromeBookmarkFolder[]>([]);
  const [folderQuery, setFolderQuery] = useState("");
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

  const filteredFolders = useMemo(() => {
    const q = folderQuery.trim().toLowerCase();
    if (!q) {
      return folders;
    }
    return folders.filter(
      (folder) =>
        folder.path.toLowerCase().includes(q) ||
        folder.name.toLowerCase().includes(q),
    );
  }, [folderQuery, folders]);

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

  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      return;
    }
    try {
      setAuthLoading(true);
      setError(null);
      const response = await chrome.runtime.sendMessage({
        type: "SIGN_IN_EMAIL_PASSWORD",
        email: email.trim(),
        password,
      });
      if (!response?.ok) {
        throw new Error(response?.error ?? "Failed to sign in");
      }
      setPassword("");
      await refresh();
    } catch (authError) {
      setError(
        authError instanceof Error ? authError.message : "Failed to sign in",
      );
    } finally {
      setAuthLoading(false);
    }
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
    <main className="mx-auto min-h-screen w-full max-w-3xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/25">
            <BookOpen className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Reading List Extension
            </h1>
            <p className="text-xs text-zinc-400">
              Account settings, keyboard shortcuts, and Chrome bookmark importer
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
            onClick={async () => {
              await chrome.runtime.sendMessage({ type: "OPEN_WEB_APP" });
            }}
            type="button"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Web App
          </button>
          {user ? (
            <button
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:border-red-500/30 hover:bg-red-500/10"
              onClick={async () => {
                await chrome.runtime.sendMessage({ type: "SIGN_OUT" });
                setImportSummary(null);
                await refresh();
              }}
              type="button"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          ) : null}
        </div>
      </header>

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
          <span>Loading account...</span>
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {!loading && !user ? (
        <section className="mx-auto max-w-md rounded-xl border border-zinc-800 bg-zinc-900/70 p-6">
          <h2 className="text-base font-semibold text-white">
            Sign in to Reading List
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Sign in with your account to sync bookmarks and import Chrome
            folders.
          </p>
          <form className="mt-4 space-y-3" onSubmit={handleSignIn}>
            <input
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Email address"
              required
              type="email"
              value={email}
            />
            <input
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              required
              type="password"
              value={password}
            />
            <button
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-400 disabled:opacity-50"
              disabled={authLoading || !email.trim() || !password}
              type="submit"
            >
              {authLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>
        </section>
      ) : null}

      {!loading && user ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Account
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-zinc-100">
                {user.email ?? user.displayName ?? "Signed in"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                Synced with Firebase Reading List
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <Keyboard className="h-3.5 w-3.5" />
                  Quick Save Shortcut
                </p>
                <kbd className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-xs font-medium text-blue-300">
                  Alt + Shift + S
                </kbd>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                Press anytime to save or remove the active tab without opening
                the popup. Customize at{" "}
                <button
                  className="text-blue-400 hover:underline"
                  onClick={() => {
                    void chrome.tabs.create({
                      url: "chrome://extensions/shortcuts",
                    });
                  }}
                  type="button"
                >
                  chrome://extensions/shortcuts
                </button>
                .
              </p>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
                  <FolderDown className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Import Chrome Bookmarks
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Select folders to import. Each folder name is saved as a tag
                    on the imported bookmarks.
                  </p>
                </div>
              </div>
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white disabled:opacity-50"
                disabled={loadingBookmarks || importing}
                onClick={() => {
                  void loadImportData();
                }}
                type="button"
              >
                <RefreshCw
                  className={
                    loadingBookmarks
                      ? "h-3.5 w-3.5 animate-spin"
                      : "h-3.5 w-3.5"
                  }
                />
                {loadingBookmarks ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {bookmarksError ? (
              <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                {bookmarksError}
              </p>
            ) : null}

            {importSummary ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-200">
                <p className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Import finished
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-emerald-100/90">
                  <span>Imported: {importSummary.imported}</span>
                  <span>·</span>
                  <span>
                    Duplicates skipped: {importSummary.skippedDuplicates}
                  </span>
                  {importSummary.deletedFromChrome > 0 ? (
                    <>
                      <span>·</span>
                      <span>
                        Removed from Chrome: {importSummary.deletedFromChrome}
                      </span>
                    </>
                  ) : null}
                  {importSummary.failed > 0 ? (
                    <>
                      <span>·</span>
                      <span className="text-red-300">
                        Failed: {importSummary.failed}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}

            {loadingBookmarks && folders.length === 0 ? (
              <div className="flex items-center gap-2 py-4 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                <span>Scanning Chrome bookmarks...</span>
              </div>
            ) : null}

            {!loadingBookmarks && folders.length === 0 ? (
              <p className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 text-center text-xs text-zinc-400">
                No HTTP/HTTPS bookmarks found in Chrome.
              </p>
            ) : null}

            {folders.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                    <input
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500/60 focus:outline-none"
                      onChange={(event) => setFolderQuery(event.target.value)}
                      placeholder="Filter folders..."
                      type="text"
                      value={folderQuery}
                    />
                    {folderQuery ? (
                      <button
                        aria-label="Clear folder search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                        onClick={() => setFolderQuery("")}
                        type="button"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>
                      {selectedFolderIds.size}/{folders.length} selected
                    </span>
                    <span>·</span>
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

                <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/70 p-2">
                  {filteredFolders.map((folder) => {
                    const checked = selectedFolderIds.has(folder.id);
                    return (
                      <label
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs transition-colors hover:bg-zinc-900"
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
                          <Folder className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          <span className="truncate font-medium text-zinc-200">
                            {folder.path}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                            #{folder.name}
                          </span>
                          <span className="w-8 text-right tabular-nums text-zinc-400">
                            {folder.bookmarks.length}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                  {filteredFolders.length === 0 ? (
                    <p className="py-4 text-center text-xs text-zinc-500">
                      No folders match "{folderQuery}".
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-3 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-center">
                  <div>
                    <p className="text-[11px] text-zinc-400">Selected</p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-zinc-100">
                      {preview.totalSelected}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-400">New to import</p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-400">
                      {preview.newItems.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-400">
                      Duplicates skipped
                    </p>
                    <p className="mt-0.5 text-lg font-bold tabular-nums text-zinc-400">
                      {preview.duplicateCount}
                    </p>
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs text-zinc-300">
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
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5" />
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
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={importing || preview.newItems.length === 0}
                    onClick={() => {
                      void handleImport();
                    }}
                    type="button"
                  >
                    {importing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Importing bookmarks...
                      </>
                    ) : (
                      <>
                        <FolderDown className="h-4 w-4" />
                        {`Import ${preview.newItems.length} ${
                          preview.newItems.length === 1
                            ? "bookmark"
                            : "bookmarks"
                        }`}
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : null}
          </section>
        </>
      ) : null}
    </main>
  );
}
