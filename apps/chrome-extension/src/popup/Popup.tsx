import type { Bookmark } from "@reading-list/firebase";
import {
  Archive,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FolderDown,
  Globe,
  Loader2,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

interface PopupState {
  user: {
    uid: string;
    displayName: string | null;
    email: string | null;
  } | null;
  currentUrl: string | null;
  currentTitle: string | null;
  currentFavicon: string | null;
  isSupportedUrl: boolean;
  isSaved: boolean;
  isArchived: boolean;
  currentBookmark: Bookmark | null;
  recent: Bookmark[];
}

const QUICK_TAGS = [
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

async function sendMessage<T = unknown>(message: unknown): Promise<T> {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.error ?? "Request failed");
  }
  return response.payload as T;
}

function getCleanDomain(url: string | null | undefined): string {
  if (!url) {
    return "";
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function getFaviconUrl(
  url: string | null | undefined,
  storedFavicon?: string | null,
): string | null {
  if (
    storedFavicon &&
    (storedFavicon.startsWith("http://") ||
      storedFavicon.startsWith("https://"))
  ) {
    return storedFavicon;
  }
  if (!url) {
    return null;
  }
  try {
    const host = new URL(url).hostname;
    return host
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`
      : null;
  } catch {
    return null;
  }
}

function toRelativeDate(bookmark: Bookmark): string {
  const timestamp = bookmark.createdAt as
    | { toMillis?: () => number; seconds?: number }
    | undefined;

  let ms: number | null = null;
  if (timestamp && typeof timestamp.toMillis === "function") {
    ms = timestamp.toMillis();
  } else if (timestamp && typeof timestamp.seconds === "number") {
    ms = timestamp.seconds * 1000;
  }

  if (!ms) {
    return "";
  }

  const diffDays = Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;

  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function Favicon({
  url,
  storedFavicon,
}: {
  url: string | null | undefined;
  storedFavicon?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const src = getFaviconUrl(url, storedFavicon);

  if (!src || failed) {
    return (
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-zinc-800 text-zinc-400">
        <Globe className="h-3 w-3" />
      </span>
    );
  }

  return (
    <img
      alt=""
      className="h-4 w-4 shrink-0 rounded-sm bg-zinc-800/80 object-contain"
      onError={() => setFailed(true)}
      src={src}
    />
  );
}

export function Popup() {
  const [state, setState] = useState<PopupState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");
  const [showCustomTagInput, setShowCustomTagInput] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingTags, setUpdatingTags] = useState(false);
  const [recentQuery, setRecentQuery] = useState("");
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setFeedback(message);
    window.setTimeout(() => {
      setFeedback((current) => (current === message ? null : current));
    }, 2200);
  }, []);

  const loadState = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      const payload = await sendMessage<PopupState>({
        type: "GET_POPUP_STATE",
      });
      setState(payload);
      if (payload.isSaved && payload.currentBookmark) {
        setSelectedTags(payload.currentBookmark.tags ?? []);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Failed to load extension state",
      );
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const filteredRecent = useMemo(() => {
    const list = state?.recent ?? [];
    const q = recentQuery.trim().toLowerCase();
    if (!q) {
      return list;
    }
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        (item.tags ?? []).some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [recentQuery, state?.recent]);

  const allDisplayTags = useMemo(() => {
    const merged = new Set<string>([...QUICK_TAGS, ...selectedTags]);
    return Array.from(merged);
  }, [selectedTags]);

  const handleToggleSave = async () => {
    if (!state?.user || !state.isSupportedUrl) {
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const wasSaved = state.isSaved;
      await sendMessage({
        type: "TOGGLE_CURRENT_TAB",
        tags: wasSaved ? undefined : selectedTags,
      });
      if (wasSaved) {
        setSelectedTags([]);
        showToast("Removed from Reading List");
      } else {
        showToast("Saved to Reading List");
      }
      await loadState(true);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to update bookmark",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTagToggle = async (tag: string) => {
    const nextTags = selectedTags.includes(tag)
      ? selectedTags.filter((item) => item !== tag)
      : [...selectedTags, tag];

    setSelectedTags(nextTags);

    if (state?.isSaved && state.currentBookmark) {
      try {
        setUpdatingTags(true);
        await sendMessage({
          type: "UPDATE_BOOKMARK_TAGS",
          bookmarkId: state.currentBookmark.id,
          tags: nextTags,
        });
        showToast("Tags updated");
        await loadState(true);
      } catch (tagError) {
        setError(
          tagError instanceof Error
            ? tagError.message
            : "Failed to update tags",
        );
      } finally {
        setUpdatingTags(false);
      }
    }
  };

  const handleAddCustomTag = async () => {
    const cleaned = customTag.replace(/^#/, "").trim();
    if (!cleaned) {
      return;
    }
    setCustomTag("");
    setShowCustomTagInput(false);
    if (!selectedTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      await handleTagToggle(cleaned);
    }
  };

  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      return;
    }
    try {
      setAuthLoading(true);
      setError(null);
      await sendMessage({
        type: "SIGN_IN_EMAIL_PASSWORD",
        email: email.trim(),
        password,
      });
      setPassword("");
      showToast("Signed in");
      await loadState();
    } catch (authError) {
      setError(
        authError instanceof Error ? authError.message : "Failed to sign in",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRestoreCurrent = async () => {
    if (!state?.currentBookmark) {
      return;
    }
    try {
      setSaving(true);
      setError(null);
      await sendMessage({
        type: "UNARCHIVE_BOOKMARK",
        bookmarkId: state.currentBookmark.id,
      });
      showToast("Restored to Reading List");
      await loadState(true);
    } catch (restoreError) {
      setError(
        restoreError instanceof Error
          ? restoreError.message
          : "Failed to restore bookmark",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveRecent = async (bookmark: Bookmark) => {
    try {
      setBusyItemId(bookmark.id);
      await sendMessage({
        type: "ARCHIVE_BOOKMARK",
        bookmarkId: bookmark.id,
      });
      showToast("Archived");
      await loadState(true);
    } catch (archiveError) {
      setError(
        archiveError instanceof Error
          ? archiveError.message
          : "Failed to archive",
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteRecent = async (bookmark: Bookmark) => {
    try {
      setBusyItemId(bookmark.id);
      await sendMessage({
        type: "DELETE_BOOKMARK",
        bookmarkId: bookmark.id,
      });
      showToast("Deleted");
      await loadState(true);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Failed to delete",
      );
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <main className="flex w-[390px] flex-col bg-[#0b0c10] text-zinc-100">
      <header className="flex items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/25">
            <BookOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold leading-tight text-white">
              Reading List
            </h1>
            <p className="truncate text-[11px] text-zinc-400">
              {state?.user
                ? (state.user.email ?? "Signed in")
                : "Sign in to sync bookmarks"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            aria-label="Open web app"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
            onClick={() => {
              void sendMessage({ type: "OPEN_WEB_APP" });
            }}
            title="Open Reading List Web App"
            type="button"
          >
            <ExternalLink className="h-4 w-4" />
          </button>
          {state?.user ? (
            <>
              <button
                aria-label="Import from Chrome"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                onClick={() => {
                  void chrome.runtime.openOptionsPage();
                }}
                title="Import Chrome Bookmarks & Settings"
                type="button"
              >
                <FolderDown className="h-4 w-4" />
              </button>
              <button
                aria-label="Sign out"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
                onClick={async () => {
                  await sendMessage({ type: "SIGN_OUT" });
                  setSelectedTags([]);
                  await loadState();
                }}
                title="Sign out"
                type="button"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : null}
        </div>
      </header>

      <div className="space-y-3 p-4">
        {feedback ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{feedback}</span>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            <span>{error}</span>
            <button
              aria-label="Dismiss error"
              className="shrink-0 text-red-300/70 hover:text-red-200"
              onClick={() => setError(null)}
              type="button"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
            <span>Loading...</span>
          </div>
        ) : !state?.user ? (
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
            <h2 className="text-sm font-semibold text-white">Sign in</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Sync pages from Chrome straight to your Reading List.
            </p>
            <form className="mt-3 space-y-2.5" onSubmit={handleSignIn}>
              <input
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email address"
                required
                type="email"
                value={email}
              />
              <input
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                required
                type="password"
                value={password}
              />
              <button
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={authLoading || !email.trim() || !password}
                type="submit"
              >
                {authLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign in</span>
                )}
              </button>
              <button
                className="w-full text-center text-[11px] text-zinc-400 underline-offset-4 hover:text-zinc-200 hover:underline"
                onClick={() => {
                  void sendMessage({ type: "OPEN_WEB_APP", path: "/login" });
                }}
                type="button"
              >
                Forgot password or need an account? Open web login
              </button>
            </form>
          </section>
        ) : (
          <>
            <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/70 p-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5">
                    <Favicon
                      storedFavicon={state.currentFavicon}
                      url={state.currentUrl}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100">
                      {state.currentTitle ||
                        state.currentUrl ||
                        "No active page"}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                      {getCleanDomain(state.currentUrl) || "Unsupported tab"}
                    </p>
                  </div>
                </div>

                {state.isSupportedUrl ? (
                  <span
                    className={
                      state.isSaved
                        ? state.isArchived
                          ? "inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300 ring-1 ring-amber-500/25"
                          : "inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/25"
                        : "inline-flex shrink-0 items-center rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400"
                    }
                  >
                    {state.isSaved ? (
                      state.isArchived ? (
                        <>
                          <Archive className="h-2.5 w-2.5" />
                          Archived
                        </>
                      ) : (
                        <>
                          <Check className="h-2.5 w-2.5" />
                          Saved
                        </>
                      )
                    ) : (
                      "Not saved"
                    )}
                  </span>
                ) : null}
              </div>

              {state.isSupportedUrl ? (
                <>
                  <div className="mt-3 flex items-center gap-2">
                    {state.isSaved && state.isArchived ? (
                      <>
                        <button
                          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-500/20 transition-colors hover:bg-blue-400 disabled:opacity-50"
                          disabled={saving}
                          onClick={() => {
                            void handleRestoreCurrent();
                          }}
                          type="button"
                        >
                          {saving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RotateCcw className="h-4 w-4" />
                          )}
                          <span>
                            {saving
                              ? "Restoring..."
                              : "Restore to Reading List"}
                          </span>
                        </button>
                        <button
                          aria-label="Delete archived page"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800/80 text-zinc-300 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                          disabled={saving}
                          onClick={() => {
                            void handleToggleSave();
                          }}
                          title="Remove from Reading List"
                          type="button"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className={
                            state.isSaved
                              ? "flex flex-1 items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                              : "flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-500/20 transition-colors hover:bg-blue-400 disabled:opacity-50"
                          }
                          disabled={saving}
                          onClick={() => {
                            void handleToggleSave();
                          }}
                          type="button"
                        >
                          {saving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : state.isSaved ? (
                            <BookmarkCheck className="h-4 w-4" />
                          ) : (
                            <BookmarkPlus className="h-4 w-4" />
                          )}
                          <span>
                            {saving
                              ? state.isSaved
                                ? "Removing..."
                                : "Saving..."
                              : state.isSaved
                                ? "Remove from Reading List"
                                : "Save Page"}
                          </span>
                          {!saving && !state.isSaved ? (
                            <kbd className="ml-1 rounded bg-blue-600/80 px-1.5 py-0.5 text-[10px] font-normal text-blue-100">
                              Alt+Shift+S
                            </kbd>
                          ) : null}
                        </button>

                        {state.isSaved && state.currentBookmark ? (
                          <button
                            aria-label="Archive current page"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800/80 text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-white disabled:opacity-50"
                            disabled={saving || busyItemId !== null}
                            onClick={() => {
                              if (state.currentBookmark) {
                                void handleArchiveRecent(state.currentBookmark);
                              }
                            }}
                            title="Move to Archive"
                            type="button"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>

                  <div className="mt-3 border-t border-zinc-800/80 pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        {state.isSaved
                          ? "Tags (click to update)"
                          : "Tags (optional)"}
                      </span>
                      {updatingTags ? (
                        <span className="text-blue-400">Updating...</span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {allDisplayTags.map((tag) => {
                        const selected = selectedTags.includes(tag);
                        return (
                          <button
                            className={
                              selected
                                ? "rounded-full bg-blue-500 px-2 py-0.5 text-[11px] font-medium text-white transition-colors"
                                : "rounded-full bg-zinc-800/90 px-2 py-0.5 text-[11px] text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-white"
                            }
                            disabled={updatingTags}
                            key={tag}
                            onClick={() => {
                              void handleTagToggle(tag);
                            }}
                            type="button"
                          >
                            #{tag}
                          </button>
                        );
                      })}

                      {!showCustomTagInput ? (
                        <button
                          className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
                          onClick={() => setShowCustomTagInput(true)}
                          type="button"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          Custom
                        </button>
                      ) : null}
                    </div>

                    {showCustomTagInput ? (
                      <div className="mt-2 flex items-center gap-1.5">
                        <input
                          className="flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                          onChange={(event) => setCustomTag(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void handleAddCustomTag();
                            } else if (event.key === "Escape") {
                              setShowCustomTagInput(false);
                              setCustomTag("");
                            }
                          }}
                          placeholder="New tag name..."
                          type="text"
                          value={customTag}
                        />
                        <button
                          className="rounded-md bg-blue-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-400"
                          onClick={() => {
                            void handleAddCustomTag();
                          }}
                          type="button"
                        >
                          Add
                        </button>
                        <button
                          aria-label="Cancel custom tag"
                          className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          onClick={() => {
                            setShowCustomTagInput(false);
                            setCustomTag("");
                          }}
                          type="button"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : (
                <p className="mt-2.5 rounded-lg bg-zinc-950/70 px-2.5 py-2 text-[11px] text-zinc-400">
                  Browser system pages cannot be saved. Navigate to any website
                  to save it in 1 click.
                </p>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Recent ({state.recent.length})
                </h2>
                <button
                  className="text-[11px] font-medium text-blue-400 hover:text-blue-300 hover:underline"
                  onClick={() => {
                    void sendMessage({ type: "OPEN_WEB_APP" });
                  }}
                  type="button"
                >
                  View all →
                </button>
              </div>

              {state.recent.length > 3 ? (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900/70 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-blue-500/60 focus:outline-none"
                    onChange={(event) => setRecentQuery(event.target.value)}
                    placeholder="Filter recent..."
                    type="text"
                    value={recentQuery}
                  />
                  {recentQuery ? (
                    <button
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                      onClick={() => setRecentQuery("")}
                      type="button"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              {filteredRecent.length === 0 ? (
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-6 text-center">
                  <p className="text-xs font-medium text-zinc-300">
                    {recentQuery ? "No matching bookmarks" : "No bookmarks yet"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {recentQuery
                      ? "Try another search term."
                      : "Click Save Page above to add your first item."}
                  </p>
                </div>
              ) : (
                <div className="max-h-[220px] space-y-1.5 overflow-y-auto pr-0.5">
                  {filteredRecent.map((bookmark) => {
                    const isBusy = busyItemId === bookmark.id;
                    const dateLabel = toRelativeDate(bookmark);
                    return (
                      <article
                        className="group flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2.5 py-2 transition-colors hover:border-zinc-700 hover:bg-zinc-900"
                        key={bookmark.id}
                      >
                        <button
                          className="flex min-w-0 flex-1 items-start gap-2 text-left"
                          onClick={() => {
                            void chrome.tabs.create({ url: bookmark.url });
                          }}
                          type="button"
                        >
                          <div className="mt-0.5">
                            <Favicon
                              storedFavicon={bookmark.favicon}
                              url={bookmark.url}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-zinc-100 group-hover:text-blue-300">
                              {bookmark.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                              <span className="truncate">
                                {getCleanDomain(bookmark.url)}
                              </span>
                              {dateLabel ? (
                                <>
                                  <span>·</span>
                                  <span>{dateLabel}</span>
                                </>
                              ) : null}
                              {(bookmark.tags ?? []).slice(0, 2).map((tag) => (
                                <span
                                  className="rounded-full bg-blue-500/15 px-1.5 py-0.2 text-[10px] text-blue-300"
                                  key={tag}
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            aria-label="Copy URL"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
                            onClick={() => {
                              void navigator.clipboard.writeText(bookmark.url);
                              showToast("URL copied");
                            }}
                            title="Copy URL"
                            type="button"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            aria-label="Archive"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
                            disabled={isBusy}
                            onClick={() => {
                              void handleArchiveRecent(bookmark);
                            }}
                            title="Archive"
                            type="button"
                          >
                            <Archive className="h-3 w-3" />
                          </button>
                          <button
                            aria-label="Delete"
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                            disabled={isBusy}
                            onClick={() => {
                              void handleDeleteRecent(bookmark);
                            }}
                            title="Delete"
                            type="button"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
