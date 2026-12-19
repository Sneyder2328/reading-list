import {
  type Bookmark,
  getAllBookmarks,
  type ImportBookmarkItem,
} from "@reading-list/firebase";
import { EmptyState, LoadingSpinner } from "@reading-list/ui";
import {
  AlertTriangle,
  ArrowDownUp,
  BookmarkX,
  LayoutGrid,
  List,
  Search,
  Tag,
  X,
} from "lucide-react";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AppHeader } from "@/components/AppHeader";
import {
  type BookmarkFormValues,
  BookmarkModal,
} from "@/components/BookmarkModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useArchiveBookmark } from "@/hooks/useArchiveBookmark";
import { useArchivedBookmarks } from "@/hooks/useArchivedBookmarks";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useCreateBookmark } from "@/hooks/useCreateBookmark";
import { useDeleteBookmark } from "@/hooks/useDeleteBookmark";
import {
  type ImportMode,
  useImportBookmarks,
} from "@/hooks/useImportBookmarks";
import { useUnarchiveBookmark } from "@/hooks/useUnarchiveBookmark";
import { useUpdateBookmark } from "@/hooks/useUpdateBookmark";
import {
  downloadBackupFile,
  parseBookmarksImport,
  serializeBookmarksExport,
} from "@/lib/backup";
import { BookmarkCard } from "@/pages/Dashboard/components";
import type { BookmarkViewMode } from "@/pages/Dashboard/components/BookmarkCard";

const SORT_PREFERENCE_KEY = "dashboard-sort-preference";
const VIEW_MODE_PREFERENCE_KEY = "dashboard-view-mode";

type SortMode = "newest" | "oldest";

interface PendingBackupImport {
  fileName: string;
  items: ImportBookmarkItem[];
  activeCount: number;
  archivedCount: number;
  skippedInvalid: number;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function sortBookmarks(bookmarks: Bookmark[], sortMode: SortMode): Bookmark[] {
  return [...bookmarks].sort((a, b) => {
    const first = a.createdAt.toMillis();
    const second = b.createdAt.toMillis();
    return sortMode === "newest" ? second - first : first - second;
  });
}

export function DashboardPage() {
  const { data, error, isLoading } = useBookmarks();
  const { data: archivedData } = useArchivedBookmarks();
  const archiveMutation = useArchiveBookmark();
  const unarchiveMutation = useUnarchiveBookmark();
  const deleteMutation = useDeleteBookmark();
  const createMutation = useCreateBookmark();
  const updateMutation = useUpdateBookmark();
  const importMutation = useImportBookmarks();
  const { signOut, user } = useAuth();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [pendingImport, setPendingImport] =
    useState<PendingBackupImport | null>(null);
  const [activeImportMode, setActiveImportMode] = useState<ImportMode | null>(
    null,
  );
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingBookmark, setEditingBookmark] = useState<Bookmark | null>(null);
  const [deletingBookmark, setDeletingBookmark] = useState<Bookmark | null>(
    null,
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [sortMode, setSortMode] = useState<SortMode>(() => {
    const stored = window.localStorage.getItem(SORT_PREFERENCE_KEY);
    return stored === "oldest" ? "oldest" : "newest";
  });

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
    const source = sortBookmarks(data ?? [], sortMode);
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

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPromptEvent(event as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const activeElementTag = document.activeElement?.tagName.toLowerCase();
      const isTyping =
        activeElementTag === "input" ||
        activeElementTag === "textarea" ||
        document.activeElement?.getAttribute("contenteditable") === "true";

      if (
        event.key === "/" &&
        !isTyping &&
        !modalMode &&
        !deletingBookmark &&
        !pendingImport
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }

      if (
        event.key === "n" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTyping &&
        !modalMode &&
        !deletingBookmark &&
        !pendingImport
      ) {
        event.preventDefault();
        setEditingBookmark(null);
        setModalMode("create");
      }

      const searchInput = searchInputRef.current;
      if (
        event.key === "Escape" &&
        searchInput &&
        document.activeElement === searchInput
      ) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInput.blur();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [deletingBookmark, modalMode, pendingImport, searchQuery]);

  const handleExport = async () => {
    if (!user) {
      return;
    }

    try {
      setIsExporting(true);
      const allBookmarks = await getAllBookmarks(user.uid);
      const backup = serializeBookmarksExport(allBookmarks);
      downloadBackupFile(backup);
      toast.success(
        `Exported ${allBookmarks.length} ${
          allBookmarks.length === 1 ? "bookmark" : "bookmarks"
        }`,
      );
    } catch (exportError) {
      toast.error(
        exportError instanceof Error
          ? exportError.message
          : "Failed to export bookmarks",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    try {
      const rawText = await file.text();
      const { items, skippedInvalid } = parseBookmarksImport(rawText);

      if (items.length === 0) {
        toast.info("No valid bookmarks found in the selected file");
        return;
      }

      const archivedCount = items.filter(
        (item) =>
          typeof item.archivedAt === "number" &&
          Number.isFinite(item.archivedAt),
      ).length;

      setPendingImport({
        fileName: file.name,
        items,
        activeCount: items.length - archivedCount,
        archivedCount,
        skippedInvalid,
      });
    } catch (importError) {
      toast.error(
        importError instanceof Error
          ? importError.message
          : "Failed to parse backup file",
      );
    }
  };

  const handleConfirmImport = async (mode: ImportMode) => {
    if (!pendingImport) {
      return;
    }

    try {
      setActiveImportMode(mode);
      const result = await importMutation.mutateAsync({
        items: pendingImport.items,
        mode,
      });
      const parts: string[] = [];
      if (mode === "replace") {
        parts.push(`Replaced ${result.deleted} with ${result.imported}`);
      } else {
        parts.push(`Imported ${result.imported}`);
      }
      if (result.skippedDuplicates > 0) {
        parts.push(`${result.skippedDuplicates} duplicates skipped`);
      }
      if (pendingImport.skippedInvalid > 0) {
        parts.push(`${pendingImport.skippedInvalid} invalid skipped`);
      }
      if (result.failed > 0) {
        parts.push(`${result.failed} failed`);
      }

      if (result.failed > 0) {
        toast.warning(parts.join(" · "));
      } else {
        toast.success(parts.join(" · "));
      }
      setPendingImport(null);
    } catch (importError) {
      toast.error(
        importError instanceof Error
          ? importError.message
          : "Failed to import backup file",
      );
    } finally {
      setActiveImportMode(null);
    }
  };

  const handleSaveBookmark = async (values: BookmarkFormValues) => {
    try {
      if (modalMode === "edit" && editingBookmark) {
        await updateMutation.mutateAsync({
          bookmarkId: editingBookmark.id,
          data: {
            url: values.url,
            title: values.title,
            tags: values.tags,
          },
        });
        toast.success("Bookmark updated");
      } else {
        await createMutation.mutateAsync({
          url: values.url,
          title: values.title,
          tags: values.tags,
        });
        toast.success("Bookmark saved");
      }
      setModalMode(null);
      setEditingBookmark(null);
    } catch (saveError) {
      toast.error(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save bookmark",
      );
    }
  };

  const handleArchive = async (bookmark: Bookmark) => {
    try {
      await archiveMutation.mutateAsync(bookmark.id);
      toast.success("Bookmark archived", {
        action: {
          label: "Undo",
          onClick: () => {
            void unarchiveMutation
              .mutateAsync(bookmark.id)
              .then(() => toast.success("Bookmark restored"))
              .catch(() => toast.error("Failed to restore bookmark"));
          },
        },
      });
    } catch {
      toast.error("Failed to archive bookmark");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBookmark) {
      return;
    }

    try {
      await deleteMutation.mutateAsync(deletingBookmark.id);
      toast.success("Bookmark deleted");
      setDeletingBookmark(null);
    } catch {
      toast.error("Failed to delete bookmark");
    }
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl p-4 sm:p-6">
      <input
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => {
          void handleImportFileChange(event);
        }}
        ref={importInputRef}
        type="file"
      />

      <AppHeader
        activeCount={data?.length}
        activeTab="dashboard"
        archivedCount={archivedData?.length}
        canInstallApp={Boolean(installPromptEvent)}
        isExporting={isExporting}
        isImporting={importMutation.isPending}
        onAddClick={() => {
          setEditingBookmark(null);
          setModalMode("create");
        }}
        onExport={() => {
          void handleExport();
        }}
        onImportClick={() => {
          importInputRef.current?.click();
        }}
        onInstallApp={async () => {
          if (!installPromptEvent) {
            return;
          }
          await installPromptEvent.prompt();
          await installPromptEvent.userChoice;
          setInstallPromptEvent(null);
        }}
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
            }}
            placeholder="Search by title, URL, or tag..."
            ref={searchInputRef}
            value={searchQuery}
          />
          {searchQuery ? (
            <button
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              onClick={() => setSearchQuery("")}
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
                window.localStorage.setItem(SORT_PREFERENCE_KEY, "newest");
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
                window.localStorage.setItem(SORT_PREFERENCE_KEY, "oldest");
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
        <section className="mb-6 flex flex-wrap items-center gap-1.5">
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
            onClick={() => setSelectedTag(null)}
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
                onClick={() =>
                  setSelectedTag((current) => (current === tag ? null : tag))
                }
                type="button"
              >
                #{tag} ({count})
              </button>
            );
          })}
        </section>
      ) : null}

      {isLoading ? (
        <section className="space-y-4">
          <LoadingSpinner label="Loading bookmarks..." />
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
                key={`bookmark-skeleton-${index}`}
              />
            ))}
          </div>
        </section>
      ) : null}

      {error ? (
        <section className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-200">
          <p className="font-medium">Failed to load bookmarks</p>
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
                ? `No bookmarks found matching ${[
                    searchQuery ? `"${searchQuery}"` : null,
                    activeTag ? `#${activeTag}` : null,
                  ]
                    .filter(Boolean)
                    .join(" in ")}`
                : "Press N or click Add link to save your first bookmark."
            }
            icon={BookmarkX}
            title="No bookmarks found"
          />
        </div>
      ) : null}

      {!isLoading && !error && filteredBookmarks.length > 0 ? (
        <section
          className={
            viewMode === "list"
              ? "space-y-2"
              : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          }
        >
          {filteredBookmarks.map((bookmark) => (
            <BookmarkCard
              bookmark={bookmark}
              key={bookmark.id}
              onDelete={(target) => setDeletingBookmark(target)}
              onEdit={(target) => {
                setEditingBookmark(target);
                setModalMode("edit");
              }}
              onPrimaryAction={(target) => {
                void handleArchive(target);
              }}
              onTagClick={(tag) => {
                setSelectedTag((current) => (current === tag ? null : tag));
              }}
              primaryAction="archive"
              selectedTag={activeTag}
              viewMode={viewMode}
            />
          ))}
        </section>
      ) : null}

      <BookmarkModal
        availableTags={allTagNames}
        initialBookmark={editingBookmark}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        mode={modalMode ?? "create"}
        onClose={() => {
          setModalMode(null);
          setEditingBookmark(null);
        }}
        onSubmit={handleSaveBookmark}
        open={modalMode !== null}
      />

      <ConfirmDialog
        confirmLabel="Delete bookmark"
        description={
          deletingBookmark
            ? `Permanently delete "${deletingBookmark.title}"? This action cannot be undone.`
            : ""
        }
        isConfirming={deleteMutation.isPending}
        onCancel={() => setDeletingBookmark(null)}
        onConfirm={handleConfirmDelete}
        open={deletingBookmark !== null}
        title="Delete bookmark?"
      />

      {pendingImport ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Import Backup
              </h2>
              <p className="mt-1 truncate text-xs text-zinc-400">
                {pendingImport.fileName}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-center">
              <div>
                <p className="text-[11px] text-zinc-400">Total</p>
                <p className="text-base font-semibold text-white">
                  {pendingImport.items.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Active</p>
                <p className="text-base font-semibold text-emerald-400">
                  {pendingImport.activeCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Archived</p>
                <p className="text-base font-semibold text-zinc-300">
                  {pendingImport.archivedCount}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Button
                className="w-full"
                disabled={importMutation.isPending}
                onClick={() => {
                  void handleConfirmImport("merge");
                }}
              >
                {activeImportMode === "merge"
                  ? "Adding new bookmarks..."
                  : "Add new only (keep existing)"}
              </Button>

              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Overwrite mode
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Deletes all current bookmarks (active &amp; archived) and
                  replaces them with this backup.
                </p>
                <Button
                  className="mt-3 w-full bg-red-600 text-white hover:bg-red-500"
                  disabled={importMutation.isPending}
                  onClick={() => {
                    void handleConfirmImport("replace");
                  }}
                >
                  {activeImportMode === "replace"
                    ? "Replacing all bookmarks..."
                    : "Replace all bookmarks"}
                </Button>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                disabled={importMutation.isPending}
                onClick={() => setPendingImport(null)}
                variant="ghost"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
