import type { Bookmark } from "@reading-list/firebase";
import { EmptyState, LoadingSpinner } from "@reading-list/ui";
import {
  ArchiveRestore,
  ArrowDownUp,
  CheckSquare,
  LayoutGrid,
  List,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/AppHeader";
import {
  type BookmarkFormValues,
  BookmarkModal,
} from "@/components/BookmarkModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useArchiveBookmark } from "@/hooks/useArchiveBookmark";
import { useArchiveBulkActions } from "@/hooks/useArchiveBulkActions";
import { useArchivedBookmarks } from "@/hooks/useArchivedBookmarks";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useUnarchiveBookmark } from "@/hooks/useUnarchiveBookmark";
import { useUpdateBookmark } from "@/hooks/useUpdateBookmark";
import { BookmarkCard } from "@/pages/Dashboard/components";
import type { BookmarkViewMode } from "@/pages/Dashboard/components/BookmarkCard";

const PAGE_SIZE = 30;
const VIEW_MODE_PREFERENCE_KEY = "dashboard-view-mode";

type SortMode = "newest" | "oldest";

function sortArchivedBookmarks(
  bookmarks: Bookmark[],
  sortMode: SortMode,
): Bookmark[] {
  return [...bookmarks].sort((a, b) => {
    const first = a.createdAt.toMillis();
    const second = b.createdAt.toMillis();
    return sortMode === "newest" ? second - first : first - second;
  });
}

export function ArchivePage() {
  const { data, error, isLoading } = useArchivedBookmarks();
  const { data: activeData } = useBookmarks();
  const unarchiveMutation = useUnarchiveBookmark();
  const archiveMutation = useArchiveBookmark();
  const updateMutation = useUpdateBookmark();
  const { bulkArchive, bulkDelete, bulkRestore, restoreDeleted } =
    useArchiveBulkActions();
  const { signOut, user } = useAuth();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [editingBookmark, setEditingBookmark] = useState<Bookmark | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastSelectedIdRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [viewMode, setViewMode] = useState<BookmarkViewMode>(() => {
    const stored = window.localStorage.getItem(VIEW_MODE_PREFERENCE_KEY);
    return stored === "list" ? "list" : "grid";
  });

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const bookmark of data ?? []) {
      for (const tag of bookmark.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => {
      if (b[1] !== a[1]) {
        return b[1] - a[1];
      }
      return a[0].localeCompare(b[0]);
    });
  }, [data]);

  const allTagNames = useMemo(
    () => availableTags.map(([tag]) => tag),
    [availableTags],
  );

  const activeTag =
    selectedTag && availableTags.some(([tag]) => tag === selectedTag)
      ? selectedTag
      : null;

  const filteredBookmarks = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const source = sortArchivedBookmarks(data ?? [], sortMode);
    return source.filter((bookmark) => {
      if (activeTag && !(bookmark.tags ?? []).includes(activeTag)) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        bookmark.title.toLowerCase().includes(query) ||
        bookmark.url.toLowerCase().includes(query) ||
        (bookmark.tags ?? []).some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }, [activeTag, data, searchQuery, sortMode]);

  const visibleBookmarks = useMemo(
    () => filteredBookmarks.slice(0, visibleCount),
    [filteredBookmarks, visibleCount],
  );

  const selectedBookmarks = useMemo(() => {
    if (selectedIds.size === 0) {
      return [];
    }
    return (data ?? []).filter((bookmark) => selectedIds.has(bookmark.id));
  }, [data, selectedIds]);

  const selectedCount = selectedBookmarks.length;
  const hasMore = visibleBookmarks.length < filteredBookmarks.length;
  const isBulkBusy = bulkDelete.isPending || bulkRestore.isPending;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const activeElementTag = document.activeElement?.tagName.toLowerCase();
      const isTyping =
        activeElementTag === "input" ||
        activeElementTag === "textarea" ||
        document.activeElement?.getAttribute("contenteditable") === "true";

      if (event.key === "/" && !isTyping && !editingBookmark) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }

      const searchInput = searchInputRef.current;
      if (event.key === "Escape") {
        if (searchInput && document.activeElement === searchInput) {
          if (searchQuery) {
            setSearchQuery("");
          } else {
            searchInput.blur();
          }
        } else if (!editingBookmark && selectedCount > 0) {
          setSelectedIds(new Set());
          lastSelectedIdRef.current = null;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingBookmark, searchQuery, selectedCount]);

  const handleToggleSelect = (bookmark: Bookmark, shiftKey: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      const shouldSelect = !previous.has(bookmark.id);

      if (shiftKey && lastSelectedIdRef.current) {
        const lastIndex = visibleBookmarks.findIndex(
          (item) => item.id === lastSelectedIdRef.current,
        );
        const currentIndex = visibleBookmarks.findIndex(
          (item) => item.id === bookmark.id,
        );

        if (lastIndex !== -1 && currentIndex !== -1) {
          const [start, end] =
            lastIndex < currentIndex
              ? [lastIndex, currentIndex]
              : [currentIndex, lastIndex];
          for (let index = start; index <= end; index += 1) {
            const id = visibleBookmarks[index].id;
            if (shouldSelect) {
              next.add(id);
            } else {
              next.delete(id);
            }
          }
          lastSelectedIdRef.current = bookmark.id;
          return next;
        }
      }

      if (shouldSelect) {
        next.add(bookmark.id);
      } else {
        next.delete(bookmark.id);
      }
      lastSelectedIdRef.current = bookmark.id;
      return next;
    });
  };

  const handleSelectVisible = () => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      for (const bookmark of visibleBookmarks) {
        next.add(bookmark.id);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(new Set(filteredBookmarks.map((bookmark) => bookmark.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    lastSelectedIdRef.current = null;
  };

  const handleRestoreSingle = async (bookmark: Bookmark) => {
    try {
      await unarchiveMutation.mutateAsync(bookmark.id);
      setSelectedIds((previous) => {
        if (!previous.has(bookmark.id)) {
          return previous;
        }
        const next = new Set(previous);
        next.delete(bookmark.id);
        return next;
      });
      toast.success("Bookmark restored", {
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            void archiveMutation
              .mutateAsync(bookmark.id)
              .then(() => toast.success("Moved back to archive"))
              .catch(() => toast.error("Failed to re-archive bookmark"));
          },
        },
      });
    } catch {
      toast.error("Failed to restore bookmark");
    }
  };

  const handleDeleteSingle = async (bookmark: Bookmark) => {
    try {
      await bulkDelete.mutateAsync([bookmark.id]);
      setSelectedIds((previous) => {
        if (!previous.has(bookmark.id)) {
          return previous;
        }
        const next = new Set(previous);
        next.delete(bookmark.id);
        return next;
      });
      toast.success("Bookmark deleted", {
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            void restoreDeleted
              .mutateAsync([bookmark])
              .then(() => toast.success("Bookmark restored to archive"))
              .catch(() => toast.error("Failed to undo deletion"));
          },
        },
      });
    } catch {
      toast.error("Failed to delete bookmark");
    }
  };

  const handleBulkRestore = async () => {
    if (selectedBookmarks.length === 0) {
      return;
    }

    const targets = [...selectedBookmarks];
    const targetIds = targets.map((bookmark) => bookmark.id);

    try {
      await bulkRestore.mutateAsync(targetIds);
      handleClearSelection();
      toast.success(
        `Restored ${targets.length} ${
          targets.length === 1 ? "bookmark" : "bookmarks"
        }`,
        {
          duration: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              void bulkArchive
                .mutateAsync(targetIds)
                .then(() =>
                  toast.success(
                    `Moved ${targets.length} ${
                      targets.length === 1 ? "bookmark" : "bookmarks"
                    } back to archive`,
                  ),
                )
                .catch(() => toast.error("Failed to undo restore"));
            },
          },
        },
      );
    } catch {
      toast.error("Failed to restore selected bookmarks");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedBookmarks.length === 0) {
      return;
    }

    const targets = [...selectedBookmarks];
    const targetIds = targets.map((bookmark) => bookmark.id);

    try {
      await bulkDelete.mutateAsync(targetIds);
      handleClearSelection();
      toast.success(
        `Deleted ${targets.length} ${
          targets.length === 1 ? "bookmark" : "bookmarks"
        }`,
        {
          duration: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              void restoreDeleted
                .mutateAsync(targets)
                .then(() =>
                  toast.success(
                    `Restored ${targets.length} deleted ${
                      targets.length === 1 ? "bookmark" : "bookmarks"
                    }`,
                  ),
                )
                .catch(() => toast.error("Failed to undo deletion"));
            },
          },
        },
      );
    } catch {
      toast.error("Failed to delete selected bookmarks");
    }
  };

  const handleUpdateBookmark = async (values: BookmarkFormValues) => {
    if (!editingBookmark) {
      return;
    }

    try {
      await updateMutation.mutateAsync({
        bookmarkId: editingBookmark.id,
        data: {
          url: values.url,
          title: values.title,
          tags: values.tags,
        },
      });
      toast.success("Bookmark updated");
      setEditingBookmark(null);
    } catch (saveError) {
      toast.error(
        saveError instanceof Error
          ? saveError.message
          : "Failed to update bookmark",
      );
    }
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl p-4 sm:p-6">
      <AppHeader
        activeCount={activeData?.length}
        activeTab="archive"
        archivedCount={data?.length}
        onSignOut={() => {
          void signOut();
        }}
        userEmail={user?.email}
      />

      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input
            className="border-zinc-800 bg-zinc-900/60 pl-9 pr-14 focus-visible:ring-blue-500/50"
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search archive by title, URL, or tag..."
            ref={searchInputRef}
            value={searchQuery}
          />
          {searchQuery ? (
            <button
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              onClick={() => {
                setSearchQuery("");
                setVisibleCount(PAGE_SIZE);
              }}
              type="button"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 sm:inline">
              /
            </kbd>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <div className="flex items-center gap-1 rounded-lg bg-zinc-900/60 p-1 ring-1 ring-zinc-800">
            <Button
              className="h-8 gap-1.5 rounded-md px-2.5 text-xs"
              onClick={() => {
                setSortMode("newest");
                setVisibleCount(PAGE_SIZE);
              }}
              variant={sortMode === "newest" ? "secondary" : "ghost"}
            >
              <ArrowDownUp className="h-3 w-3 rotate-180" />
              Newest
            </Button>
            <Button
              className="h-8 gap-1.5 rounded-md px-2.5 text-xs"
              onClick={() => {
                setSortMode("oldest");
                setVisibleCount(PAGE_SIZE);
              }}
              variant={sortMode === "oldest" ? "secondary" : "ghost"}
            >
              <ArrowDownUp className="h-3 w-3" />
              Oldest
            </Button>
          </div>

          <fieldset
            aria-label="View mode"
            className="flex items-center gap-1 rounded-lg border-0 bg-zinc-900/60 p-1 ring-1 ring-zinc-800"
          >
            <button
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              className={
                viewMode === "grid"
                  ? "inline-flex h-8 w-8 items-center justify-center rounded-md bg-zinc-800 text-white"
                  : "inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
              }
              onClick={() => {
                setViewMode("grid");
                window.localStorage.setItem(VIEW_MODE_PREFERENCE_KEY, "grid");
              }}
              title="Card view"
              type="button"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              className={
                viewMode === "list"
                  ? "inline-flex h-8 w-8 items-center justify-center rounded-md bg-zinc-800 text-white"
                  : "inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
              }
              onClick={() => {
                setViewMode("list");
                window.localStorage.setItem(VIEW_MODE_PREFERENCE_KEY, "list");
              }}
              title="Compact list view"
              type="button"
            >
              <List className="h-4 w-4" />
            </button>
          </fieldset>
        </div>
      </section>

      {availableTags.length > 0 ? (
        <section className="mb-5 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs text-zinc-500">
            <Tag className="h-3.5 w-3.5" />
            Tags:
          </span>
          <button
            className={
              activeTag === null
                ? "rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-950 transition-colors"
                : "rounded-full bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800 transition-colors hover:bg-zinc-800"
            }
            onClick={() => {
              setSelectedTag(null);
              setVisibleCount(PAGE_SIZE);
            }}
            type="button"
          >
            All ({data?.length ?? 0})
          </button>
          {availableTags.map(([tag, count]) => {
            const isSelected = activeTag === tag;
            return (
              <button
                className={
                  isSelected
                    ? "rounded-full bg-blue-500 px-2.5 py-1 text-xs font-medium text-white transition-colors"
                    : "rounded-full bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-zinc-800 transition-colors hover:bg-zinc-800"
                }
                key={tag}
                onClick={() => {
                  setSelectedTag((current) => (current === tag ? null : tag));
                  setVisibleCount(PAGE_SIZE);
                }}
                type="button"
              >
                #{tag} ({count})
              </button>
            );
          })}
        </section>
      ) : null}

      {!isLoading && !error && filteredBookmarks.length > 0 ? (
        selectedCount > 0 ? (
          <section className="sticky top-3 z-30 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/40 bg-zinc-900/95 px-4 py-2.5 shadow-xl backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-white">
                {selectedCount} selected
              </span>
              {selectedCount < visibleBookmarks.length ? (
                <button
                  className="text-blue-400 hover:text-blue-300 hover:underline"
                  disabled={isBulkBusy}
                  onClick={handleSelectVisible}
                  type="button"
                >
                  Select visible ({visibleBookmarks.length})
                </button>
              ) : null}
              {selectedCount < filteredBookmarks.length ? (
                <button
                  className="text-blue-400 hover:text-blue-300 hover:underline"
                  disabled={isBulkBusy}
                  onClick={handleSelectAllFiltered}
                  type="button"
                >
                  Select all matching ({filteredBookmarks.length})
                </button>
              ) : null}
              <button
                className="text-zinc-400 hover:text-zinc-200 hover:underline"
                disabled={isBulkBusy}
                onClick={handleClearSelection}
                type="button"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                className="h-8 gap-1.5 px-3 text-xs"
                disabled={isBulkBusy}
                onClick={() => {
                  void handleBulkRestore();
                }}
                variant="secondary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {bulkRestore.isPending
                  ? "Restoring..."
                  : `Restore (${selectedCount})`}
              </Button>
              <Button
                className="h-8 gap-1.5 px-3 text-xs"
                disabled={isBulkBusy}
                onClick={() => {
                  void handleBulkDelete();
                }}
                variant="danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {bulkDelete.isPending
                  ? "Deleting..."
                  : `Delete (${selectedCount})`}
              </Button>
            </div>
          </section>
        ) : (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>
              Tip: click checkboxes (or Shift+click) to select multiple items.
            </span>
            <button
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-200"
              onClick={handleSelectVisible}
              type="button"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Select visible ({visibleBookmarks.length})
            </button>
          </div>
        )
      ) : null}

      {isLoading ? (
        <section className="space-y-4">
          <LoadingSpinner label="Loading archive..." />
          <div
            className={
              viewMode === "list"
                ? "space-y-2.5"
                : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            }
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                className={
                  viewMode === "list"
                    ? "h-14 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
                    : "h-40 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
                }
                key={`archived-skeleton-${index}`}
              />
            ))}
          </div>
        </section>
      ) : null}

      {error ? (
        <section className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-200">
          <p className="font-medium">Failed to load archive</p>
          <p className="mt-1 text-sm text-red-300/80">
            {error instanceof Error ? error.message : "Unknown error"}
          </p>
        </section>
      ) : null}

      {!isLoading && !error && filteredBookmarks.length === 0 ? (
        <div className="py-12">
          <EmptyState
            description={
              searchQuery || activeTag
                ? `No archived bookmarks matching ${[
                    searchQuery ? `"${searchQuery}"` : null,
                    activeTag ? `#${activeTag}` : null,
                  ]
                    .filter(Boolean)
                    .join(" in ")}`
                : "Archived bookmarks will appear here."
            }
            icon={ArchiveRestore}
            title="No archived bookmarks"
          />
        </div>
      ) : null}

      {!isLoading && !error && visibleBookmarks.length > 0 ? (
        <>
          <section
            className={
              viewMode === "list"
                ? "space-y-2"
                : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            }
          >
            {visibleBookmarks.map((bookmark) => (
              <BookmarkCard
                bookmark={bookmark}
                key={bookmark.id}
                onDelete={(target) => {
                  void handleDeleteSingle(target);
                }}
                onEdit={(target) => setEditingBookmark(target)}
                onPrimaryAction={(target) => {
                  void handleRestoreSingle(target);
                }}
                onTagClick={(tag) => {
                  setSelectedTag((current) => (current === tag ? null : tag));
                  setVisibleCount(PAGE_SIZE);
                }}
                onToggleSelect={handleToggleSelect}
                primaryAction="restore"
                selectable
                selected={selectedIds.has(bookmark.id)}
                selectedTag={activeTag}
                viewMode={viewMode}
              />
            ))}
          </section>

          <footer className="mt-8 flex flex-col items-center gap-3 pb-4">
            <p className="text-xs text-zinc-500">
              Showing {visibleBookmarks.length} of {filteredBookmarks.length}{" "}
              archived bookmarks
            </p>
            {hasMore ? (
              <Button
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                variant="secondary"
              >
                Load more (
                {Math.min(
                  PAGE_SIZE,
                  filteredBookmarks.length - visibleBookmarks.length,
                )}
                )
              </Button>
            ) : null}
          </footer>
        </>
      ) : null}

      <BookmarkModal
        availableTags={allTagNames}
        initialBookmark={editingBookmark}
        isSubmitting={updateMutation.isPending}
        mode="edit"
        onClose={() => setEditingBookmark(null)}
        onSubmit={handleUpdateBookmark}
        open={editingBookmark !== null}
      />
    </main>
  );
}
