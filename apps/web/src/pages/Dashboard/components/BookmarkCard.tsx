import type { Bookmark } from "@reading-list/firebase";
import {
  Archive,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import {
  formatRelativeDate,
  getBookmarkDomain,
  getFaviconUrl,
} from "@/lib/bookmarkDisplay";
import { cn } from "@/lib/utils";

export type BookmarkViewMode = "grid" | "list";

interface BookmarkCardProps {
  bookmark: Bookmark;
  viewMode?: BookmarkViewMode;
  selectedTag?: string | null;
  primaryAction?: "archive" | "restore";
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (bookmark: Bookmark, shiftKey: boolean) => void;
  onPrimaryAction: (bookmark: Bookmark) => void;
  onEdit?: (bookmark: Bookmark) => void;
  onDelete: (bookmark: Bookmark) => void;
  onTagClick?: (tag: string) => void;
}

function BookmarkFavicon({
  url,
  storedFavicon,
}: {
  url: string;
  storedFavicon?: string;
}) {
  const [failed, setFailed] = useState(false);
  const faviconUrl = getFaviconUrl(url, storedFavicon);

  if (!faviconUrl || failed) {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-zinc-800 text-zinc-400">
        <Globe className="h-3 w-3" />
      </span>
    );
  }

  return (
    <img
      alt=""
      className="h-4 w-4 shrink-0 rounded-sm bg-zinc-800/80 object-contain"
      loading="lazy"
      onError={() => setFailed(true)}
      src={faviconUrl}
    />
  );
}

function SelectionCheckbox({
  selected,
  title,
  onToggle,
}: {
  selected: boolean;
  title: string;
  onToggle: (shiftKey: boolean) => void;
}) {
  return (
    <button
      aria-label={`Select ${title}`}
      aria-pressed={selected}
      className={cn(
        "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors",
        selected
          ? "border-blue-500 bg-blue-500 text-white"
          : "border-zinc-600 bg-zinc-950/70 text-transparent hover:border-zinc-400",
      )}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(event.shiftKey);
      }}
      type="button"
    >
      <Check className="h-3 w-3 stroke-[3]" />
    </button>
  );
}

export function BookmarkCard({
  bookmark,
  viewMode = "grid",
  selectedTag,
  primaryAction = "archive",
  selectable = false,
  selected = false,
  onToggleSelect,
  onPrimaryAction,
  onEdit,
  onDelete,
  onTagClick,
}: BookmarkCardProps) {
  const domain = getBookmarkDomain(bookmark.url);
  const dateLabel = formatRelativeDate(
    primaryAction === "restore" && bookmark.archivedAt
      ? bookmark.archivedAt
      : bookmark.createdAt,
  );

  const handleCopy = () => {
    void navigator.clipboard.writeText(bookmark.url);
    toast.success("URL copied to clipboard");
  };

  if (viewMode === "list") {
    return (
      <article
        className={cn(
          "group flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all",
          selected
            ? "border-blue-500/60 bg-blue-500/[0.07] ring-1 ring-blue-500/30"
            : "border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {selectable && onToggleSelect ? (
            <SelectionCheckbox
              onToggle={(shiftKey) => onToggleSelect(bookmark, shiftKey)}
              selected={selected}
              title={bookmark.title}
            />
          ) : null}
          <BookmarkFavicon
            storedFavicon={bookmark.favicon}
            url={bookmark.url}
          />
          <div className="min-w-0 flex-1">
            <a
              className="group/link inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-zinc-100 transition-colors hover:text-blue-300"
              href={bookmark.url}
              rel="noopener noreferrer"
              target="_blank"
            >
              <span className="truncate">{bookmark.title}</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/link:opacity-70" />
            </a>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span className="truncate">{domain}</span>
              {dateLabel ? (
                <>
                  <span>·</span>
                  <span className="shrink-0">{dateLabel}</span>
                </>
              ) : null}
              {bookmark.tags && bookmark.tags.length > 0 ? (
                <span className="flex flex-wrap items-center gap-1">
                  {bookmark.tags.map((tag) => {
                    const isSelected = selectedTag === tag;
                    return (
                      <button
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors",
                          isSelected
                            ? "bg-blue-500 text-white"
                            : "bg-blue-500/15 text-blue-300 hover:bg-blue-500/25",
                        )}
                        key={tag}
                        onClick={() => onTagClick?.(tag)}
                        type="button"
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
            onClick={() => onPrimaryAction(bookmark)}
            title={
              primaryAction === "archive"
                ? "Archive bookmark"
                : "Restore bookmark"
            }
            type="button"
          >
            {primaryAction === "archive" ? (
              <>
                <Archive className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Archive</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Restore</span>
              </>
            )}
          </button>

          <button
            aria-label="Copy URL"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            onClick={handleCopy}
            title="Copy URL"
            type="button"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          {onEdit ? (
            <button
              aria-label="Edit bookmark"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
              onClick={() => onEdit(bookmark)}
              title="Edit bookmark"
              type="button"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : null}

          <button
            aria-label="Delete bookmark"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
            onClick={() => onDelete(bookmark)}
            title="Delete permanently"
            type="button"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </article>
    );
  }

  return (
    <Card
      className={cn(
        "group flex flex-col justify-between overflow-hidden transition-all",
        selected
          ? "border-blue-500/60 bg-blue-500/[0.07] ring-1 ring-blue-500/30"
          : "hover:border-zinc-700 hover:bg-zinc-900 hover:shadow-lg hover:shadow-black/20",
      )}
    >
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
          <div className="flex min-w-0 items-center gap-2">
            {selectable && onToggleSelect ? (
              <SelectionCheckbox
                onToggle={(shiftKey) => onToggleSelect(bookmark, shiftKey)}
                selected={selected}
                title={bookmark.title}
              />
            ) : null}
            <BookmarkFavicon
              storedFavicon={bookmark.favicon}
              url={bookmark.url}
            />
            <span className="truncate font-medium text-zinc-400">{domain}</span>
          </div>
          {dateLabel ? (
            <span className="shrink-0 text-[11px] text-zinc-500">
              {dateLabel}
            </span>
          ) : null}
        </div>

        <a
          className="group/link block"
          href={bookmark.url}
          rel="noopener noreferrer"
          target="_blank"
        >
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-zinc-100 transition-colors group-hover/link:text-blue-300">
            {bookmark.title}
          </h3>
        </a>

        {bookmark.tags && bookmark.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {bookmark.tags.map((tag) => {
              const isSelected = selectedTag === tag;
              return (
                <button
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors",
                    isSelected
                      ? "bg-blue-500 text-white"
                      : "bg-blue-500/15 text-blue-300 hover:bg-blue-500/25",
                  )}
                  key={tag}
                  onClick={() => onTagClick?.(tag)}
                  type="button"
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-1 border-t border-zinc-800/80 bg-zinc-950/30 px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
            onClick={() => onPrimaryAction(bookmark)}
            title={
              primaryAction === "archive"
                ? "Archive bookmark"
                : "Restore bookmark"
            }
            type="button"
          >
            {primaryAction === "archive" ? (
              <>
                <Archive className="h-3.5 w-3.5" />
                <span>Archive</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore</span>
              </>
            )}
          </button>

          <button
            aria-label="Copy URL"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            onClick={handleCopy}
            title="Copy URL"
            type="button"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          {onEdit ? (
            <button
              aria-label="Edit bookmark"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
              onClick={() => onEdit(bookmark)}
              title="Edit bookmark"
              type="button"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          <a
            aria-label="Open link in new tab"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            href={bookmark.url}
            rel="noopener noreferrer"
            target="_blank"
            title="Open in new tab"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            aria-label="Delete bookmark"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
            onClick={() => onDelete(bookmark)}
            title="Delete permanently"
            type="button"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </Card>
  );
}
