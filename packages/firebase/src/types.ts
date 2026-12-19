import type { Timestamp } from "firebase/firestore";

export interface AuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export interface Bookmark {
  id: string;
  userId: string;
  url: string;
  normalizedUrl: string;
  title: string;
  favicon?: string;
  description?: string;
  tags?: string[];
  createdAt: Timestamp;
  archivedAt?: Timestamp | null;
}

export interface CreateBookmarkInput {
  url: string;
  title: string;
  favicon?: string;
  description?: string;
  tags?: string[];
  createdAt?: number;
  archivedAt?: number | null;
}

export interface UpdateBookmarkInput {
  url?: string;
  title?: string;
  description?: string | null;
  tags?: string[];
}

export interface ImportBookmarkItem extends CreateBookmarkInput {
  chromeBookmarkId?: string;
}

export interface ImportBookmarksResult {
  imported: number;
  skippedDuplicates: number;
  failed: number;
  importedNormalizedUrls: string[];
  importedChromeIds: string[];
}

export interface ReplaceBookmarksResult extends ImportBookmarksResult {
  deleted: number;
}
