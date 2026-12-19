import type { Bookmark } from "@reading-list/firebase";
import { Plus, X } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_TAG_SUGGESTIONS,
  normalizeInputUrl,
} from "@/lib/bookmarkDisplay";

export interface BookmarkFormValues {
  url: string;
  title: string;
  tags: string[];
}

interface BookmarkModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialBookmark?: Bookmark | null;
  availableTags: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: BookmarkFormValues) => Promise<void> | void;
}

export function BookmarkModal({
  open,
  mode,
  initialBookmark,
  availableTags,
  isSubmitting,
  onClose,
  onSubmit,
}: BookmarkModalProps) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (mode === "edit" && initialBookmark) {
      setUrl(initialBookmark.url);
      setTitle(initialBookmark.title);
      setTags(initialBookmark.tags ?? []);
    } else {
      setUrl("");
      setTitle("");
      setTags([]);
    }
    setTagDraft("");
    setUrlError(null);

    const timer = window.setTimeout(() => {
      urlInputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [initialBookmark, mode, open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSubmitting, onClose, open]);

  const suggestedTags = useMemo(() => {
    const merged = new Set<string>([
      ...availableTags,
      ...DEFAULT_TAG_SUGGESTIONS,
    ]);
    const selectedLower = new Set(tags.map((tag) => tag.toLowerCase()));
    return Array.from(merged).filter(
      (tag) => !selectedLower.has(tag.toLowerCase()),
    );
  }, [availableTags, tags]);

  if (!open) {
    return null;
  }

  const addTag = (rawTag: string) => {
    const cleaned = rawTag.replace(/^#/, "").trim();
    if (!cleaned) {
      return;
    }
    const exists = tags.some(
      (existing) => existing.toLowerCase() === cleaned.toLowerCase(),
    );
    if (!exists) {
      setTags((current) => [...current, cleaned]);
    }
    setTagDraft("");
  };

  const removeTag = (tagToRemove: string) => {
    setTags((current) => current.filter((tag) => tag !== tagToRemove));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedUrl = normalizeInputUrl(url);
    if (!normalizedUrl) {
      setUrlError("Please enter a valid URL (e.g. https://example.com)");
      return;
    }

    const finalTags = [...tags];
    const pendingTag = tagDraft.replace(/^#/, "").trim();
    if (
      pendingTag &&
      !finalTags.some((tag) => tag.toLowerCase() === pendingTag.toLowerCase())
    ) {
      finalTags.push(pendingTag);
    }

    setUrlError(null);
    await onSubmit({
      url: normalizedUrl,
      title: title.trim() || normalizedUrl,
      tags: finalTags,
    });
  };

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {mode === "create" ? "Add Bookmark" : "Edit Bookmark"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {mode === "create"
                ? "Save a link directly to your reading list."
                : "Update the title, URL, or tags for this bookmark."}
            </p>
          </div>
          <button
            aria-label="Close dialog"
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            disabled={isSubmitting}
            onClick={onClose}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label
              className="block text-xs font-medium text-zinc-300"
              htmlFor="bookmark-url"
            >
              URL
            </label>
            <Input
              className="border-zinc-800 bg-zinc-950"
              id="bookmark-url"
              onChange={(event) => {
                setUrl(event.target.value);
                if (urlError) {
                  setUrlError(null);
                }
              }}
              placeholder="https://example.com/article"
              ref={urlInputRef}
              required
              value={url}
            />
            {urlError ? (
              <p className="text-xs text-red-400">{urlError}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              className="block text-xs font-medium text-zinc-300"
              htmlFor="bookmark-title"
            >
              Title
            </label>
            <Input
              className="border-zinc-800 bg-zinc-950"
              id="bookmark-title"
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Article title (optional, defaults to URL)"
              value={title}
            />
          </div>

          <div className="space-y-2">
            <label
              className="block text-xs font-medium text-zinc-300"
              htmlFor="bookmark-tag-input"
            >
              Tags
            </label>

            {tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-blue-500/20 px-2.5 py-0.5 text-xs font-medium text-blue-300"
                    key={tag}
                  >
                    #{tag}
                    <button
                      aria-label={`Remove ${tag}`}
                      className="rounded-full p-0.5 hover:bg-blue-500/30"
                      onClick={() => removeTag(tag)}
                      type="button"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex gap-2">
              <Input
                className="border-zinc-800 bg-zinc-950"
                id="bookmark-tag-input"
                onChange={(event) => setTagDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === ",") {
                    event.preventDefault();
                    addTag(tagDraft);
                  }
                }}
                placeholder="Type a tag and press Enter..."
                value={tagDraft}
              />
              <Button
                className="shrink-0 gap-1 px-3 text-xs"
                disabled={!tagDraft.trim()}
                onClick={() => addTag(tagDraft)}
                type="button"
                variant="secondary"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>

            {suggestedTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {suggestedTags.slice(0, 12).map((suggestion) => (
                  <button
                    className="rounded-full bg-zinc-800/80 px-2.5 py-0.5 text-[11px] text-zinc-300 ring-1 ring-zinc-700/80 transition-colors hover:bg-zinc-700 hover:text-white"
                    key={suggestion}
                    onClick={() => addTag(suggestion)}
                    type="button"
                  >
                    + {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              disabled={isSubmitting}
              onClick={onClose}
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>
            <Button disabled={isSubmitting} type="submit">
              {isSubmitting
                ? mode === "create"
                  ? "Saving..."
                  : "Updating..."
                : mode === "create"
                  ? "Save bookmark"
                  : "Save changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
