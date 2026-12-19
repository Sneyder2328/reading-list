import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import { firebaseDb } from "./app";
import type {
  Bookmark,
  CreateBookmarkInput,
  ImportBookmarkItem,
  ImportBookmarksResult,
  ReplaceBookmarksResult,
  UpdateBookmarkInput,
} from "./types";
import { canonicalizeBookmarkUrl, normalizeBookmarkUrl } from "./url";

const BOOKMARKS_COLLECTION = "bookmarks";
const FIRESTORE_BATCH_LIMIT = 450;

function normalizeTags(tags?: unknown): string[] | undefined {
  if (!Array.isArray(tags)) {
    return undefined;
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const rawTag of tags) {
    if (typeof rawTag !== "string") {
      continue;
    }
    const trimmed = rawTag.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push(trimmed);
  }

  return normalized.length > 0 ? normalized : undefined;
}

function toBookmark(id: string, data: Record<string, unknown>): Bookmark {
  const createdAt =
    data.createdAt instanceof Timestamp ? data.createdAt : Timestamp.now();
  const archivedAt =
    data.archivedAt instanceof Timestamp ? data.archivedAt : null;

  return {
    id,
    userId: data.userId as string,
    url: data.url as string,
    normalizedUrl: data.normalizedUrl as string,
    title: data.title as string,
    favicon: (data.favicon as string | null | undefined) ?? undefined,
    description: (data.description as string | null | undefined) ?? undefined,
    tags: normalizeTags(data.tags),
    createdAt,
    archivedAt,
  };
}

async function getBookmarkByNormalizedUrl(
  userId: string,
  normalizedUrl: string,
): Promise<Bookmark | null> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const bookmarksQuery = query(
    bookmarksRef,
    where("userId", "==", userId),
    where("normalizedUrl", "==", normalizedUrl),
    limit(1),
  );
  const snapshot = await getDocs(bookmarksQuery);
  if (snapshot.empty) {
    return null;
  }

  const bookmarkDoc = snapshot.docs[0];
  return toBookmark(bookmarkDoc.id, bookmarkDoc.data());
}

export async function getBookmarks(userId: string): Promise<Bookmark[]> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const bookmarksQuery = query(
    bookmarksRef,
    where("userId", "==", userId),
    where("archivedAt", "==", null),
    orderBy("createdAt", "desc"),
  );
  const snapshot = await getDocs(bookmarksQuery);
  return snapshot.docs.map((bookmarkDoc) =>
    toBookmark(bookmarkDoc.id, bookmarkDoc.data()),
  );
}

export async function getArchivedBookmarks(
  userId: string,
): Promise<Bookmark[]> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const bookmarksQuery = query(bookmarksRef, where("userId", "==", userId));
  const snapshot = await getDocs(bookmarksQuery);
  return snapshot.docs
    .map((bookmarkDoc) => toBookmark(bookmarkDoc.id, bookmarkDoc.data()))
    .filter((bookmark) => bookmark.archivedAt !== null)
    .sort((a, b) => {
      const first = a.archivedAt?.toMillis() ?? a.createdAt.toMillis();
      const second = b.archivedAt?.toMillis() ?? b.createdAt.toMillis();
      return second - first;
    });
}

export async function getRecentBookmarks(
  userId: string,
  maxItems = 10,
): Promise<Bookmark[]> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const bookmarksQuery = query(
    bookmarksRef,
    where("userId", "==", userId),
    where("archivedAt", "==", null),
    orderBy("createdAt", "desc"),
    limit(maxItems),
  );
  const snapshot = await getDocs(bookmarksQuery);
  return snapshot.docs.map((bookmarkDoc) =>
    toBookmark(bookmarkDoc.id, bookmarkDoc.data()),
  );
}

export async function findBookmarkByUrl(
  userId: string,
  url: string,
): Promise<Bookmark | null> {
  const normalizedUrl = normalizeBookmarkUrl(url);
  const exact = await getBookmarkByNormalizedUrl(userId, normalizedUrl);
  if (exact) {
    return exact;
  }

  const targetCanonical = canonicalizeBookmarkUrl(url);
  const all = await getAllBookmarks(userId);
  return (
    all.find(
      (bookmark) => canonicalizeBookmarkUrl(bookmark.url) === targetCanonical,
    ) ?? null
  );
}

export async function isUrlSaved(
  userId: string,
  url: string,
): Promise<boolean> {
  const bookmark = await findBookmarkByUrl(userId, url);
  return bookmark !== null;
}

export async function createBookmark(
  userId: string,
  data: CreateBookmarkInput,
): Promise<Bookmark> {
  const normalizedUrl = normalizeBookmarkUrl(data.url);
  const existing = await findBookmarkByUrl(userId, data.url);
  if (existing) {
    return existing;
  }

  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const tags = normalizeTags(data.tags);
  const createdAt =
    typeof data.createdAt === "number" && Number.isFinite(data.createdAt)
      ? Timestamp.fromMillis(data.createdAt)
      : Timestamp.now();
  const bookmarkToCreate = {
    userId,
    url: data.url,
    normalizedUrl,
    title: data.title,
    favicon: data.favicon ?? null,
    description: data.description ?? null,
    tags: tags ?? [],
    createdAt,
    archivedAt: null,
  };
  const createdBookmark = await addDoc(bookmarksRef, bookmarkToCreate);
  return {
    id: createdBookmark.id,
    ...bookmarkToCreate,
    favicon: data.favicon,
    description: data.description,
    tags,
  };
}

export async function getAllBookmarks(userId: string): Promise<Bookmark[]> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const bookmarksQuery = query(bookmarksRef, where("userId", "==", userId));
  const snapshot = await getDocs(bookmarksQuery);
  return snapshot.docs
    .map((bookmarkDoc) => toBookmark(bookmarkDoc.id, bookmarkDoc.data()))
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
}

export async function getAllUserNormalizedUrls(
  userId: string,
): Promise<string[]> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const bookmarksQuery = query(bookmarksRef, where("userId", "==", userId));
  const snapshot = await getDocs(bookmarksQuery);

  return snapshot.docs.map((bookmarkDoc) => {
    const data = bookmarkDoc.data();
    if (typeof data.normalizedUrl === "string" && data.normalizedUrl) {
      return data.normalizedUrl;
    }
    return normalizeBookmarkUrl(String(data.url ?? ""));
  });
}

export async function importBookmarksBatch(
  userId: string,
  items: ImportBookmarkItem[],
): Promise<ImportBookmarksResult> {
  const existingUrls = new Set(await getAllUserNormalizedUrls(userId));
  const toCreate: Array<{
    item: ImportBookmarkItem;
    normalizedUrl: string;
    tags: string[];
    createdAt: Timestamp;
    archivedAt: Timestamp | null;
  }> = [];

  let skippedDuplicates = 0;

  for (const item of items) {
    const normalizedUrl = normalizeBookmarkUrl(item.url);
    if (existingUrls.has(normalizedUrl)) {
      skippedDuplicates += 1;
      continue;
    }

    existingUrls.add(normalizedUrl);
    const createdAt =
      typeof item.createdAt === "number" && Number.isFinite(item.createdAt)
        ? Timestamp.fromMillis(item.createdAt)
        : Timestamp.now();
    const archivedAt =
      typeof item.archivedAt === "number" && Number.isFinite(item.archivedAt)
        ? Timestamp.fromMillis(item.archivedAt)
        : null;

    toCreate.push({
      item,
      normalizedUrl,
      tags: normalizeTags(item.tags) ?? [],
      createdAt,
      archivedAt,
    });
  }

  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  let imported = 0;
  let failed = 0;
  const importedNormalizedUrls: string[] = [];
  const importedChromeIds: string[] = [];

  for (let start = 0; start < toCreate.length; start += FIRESTORE_BATCH_LIMIT) {
    const chunk = toCreate.slice(start, start + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(firebaseDb);

    for (const entry of chunk) {
      const bookmarkRef = doc(bookmarksRef);
      batch.set(bookmarkRef, {
        userId,
        url: entry.item.url,
        normalizedUrl: entry.normalizedUrl,
        title: entry.item.title || entry.item.url,
        favicon: entry.item.favicon ?? null,
        description: entry.item.description ?? null,
        tags: entry.tags,
        createdAt: entry.createdAt,
        archivedAt: entry.archivedAt,
      });
    }

    try {
      await batch.commit();
      imported += chunk.length;
      for (const entry of chunk) {
        if (!entry.archivedAt) {
          importedNormalizedUrls.push(entry.normalizedUrl);
        }
        if (entry.item.chromeBookmarkId) {
          importedChromeIds.push(entry.item.chromeBookmarkId);
        }
      }
    } catch {
      failed += chunk.length;
    }
  }

  return {
    imported,
    skippedDuplicates,
    failed,
    importedNormalizedUrls,
    importedChromeIds,
  };
}

export async function replaceAllBookmarks(
  userId: string,
  items: ImportBookmarkItem[],
): Promise<ReplaceBookmarksResult> {
  const bookmarksRef = collection(firebaseDb, BOOKMARKS_COLLECTION);
  const existingSnapshot = await getDocs(
    query(bookmarksRef, where("userId", "==", userId)),
  );

  let deleted = 0;
  for (
    let start = 0;
    start < existingSnapshot.docs.length;
    start += FIRESTORE_BATCH_LIMIT
  ) {
    const chunk = existingSnapshot.docs.slice(
      start,
      start + FIRESTORE_BATCH_LIMIT,
    );
    const batch = writeBatch(firebaseDb);
    for (const bookmarkDoc of chunk) {
      batch.delete(bookmarkDoc.ref);
    }
    await batch.commit();
    deleted += chunk.length;
  }

  const importResult = await importBookmarksBatch(userId, items);
  return {
    ...importResult,
    deleted,
  };
}

export async function toggleBookmark(
  userId: string,
  url: string,
  data: Omit<CreateBookmarkInput, "url">,
): Promise<{ action: "saved" | "unsaved"; bookmark: Bookmark | null }> {
  const existing = await findBookmarkByUrl(userId, url);

  if (!existing) {
    const bookmark = await createBookmark(userId, { ...data, url });
    return { action: "saved", bookmark };
  }

  await deleteDoc(doc(firebaseDb, BOOKMARKS_COLLECTION, existing.id));
  return { action: "unsaved", bookmark: null };
}

export async function archiveBookmark(bookmarkId: string): Promise<void> {
  const bookmarkRef = doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId);
  await updateDoc(bookmarkRef, {
    archivedAt: Timestamp.now(),
  });
}

export async function unarchiveBookmark(bookmarkId: string): Promise<void> {
  const bookmarkRef = doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId);
  await updateDoc(bookmarkRef, {
    archivedAt: null,
  });
}

export async function updateBookmark(
  bookmarkId: string,
  data: UpdateBookmarkInput,
): Promise<void> {
  const bookmarkRef = doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId);
  const updates: Record<string, unknown> = {};

  if (typeof data.url === "string") {
    const trimmedUrl = data.url.trim();
    if (trimmedUrl) {
      updates.url = trimmedUrl;
      updates.normalizedUrl = normalizeBookmarkUrl(trimmedUrl);
    }
  }

  if (typeof data.title === "string") {
    const trimmedTitle = data.title.trim();
    if (trimmedTitle) {
      updates.title = trimmedTitle;
    }
  }

  if (data.description !== undefined) {
    updates.description = data.description?.trim() || null;
  }

  if (data.tags !== undefined) {
    updates.tags = normalizeTags(data.tags) ?? [];
  }

  if (Object.keys(updates).length === 0) {
    return;
  }

  await updateDoc(bookmarkRef, updates);
}

export async function deleteBookmark(bookmarkId: string): Promise<void> {
  await deleteDoc(doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId));
}

export async function deleteBookmarksBatch(
  bookmarkIds: string[],
): Promise<void> {
  for (
    let start = 0;
    start < bookmarkIds.length;
    start += FIRESTORE_BATCH_LIMIT
  ) {
    const chunk = bookmarkIds.slice(start, start + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(firebaseDb);
    for (const bookmarkId of chunk) {
      batch.delete(doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId));
    }
    await batch.commit();
  }
}

export async function unarchiveBookmarksBatch(
  bookmarkIds: string[],
): Promise<void> {
  for (
    let start = 0;
    start < bookmarkIds.length;
    start += FIRESTORE_BATCH_LIMIT
  ) {
    const chunk = bookmarkIds.slice(start, start + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(firebaseDb);
    for (const bookmarkId of chunk) {
      batch.update(doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId), {
        archivedAt: null,
      });
    }
    await batch.commit();
  }
}

export async function archiveBookmarksBatch(
  bookmarkIds: string[],
): Promise<void> {
  const archivedAt = Timestamp.now();
  for (
    let start = 0;
    start < bookmarkIds.length;
    start += FIRESTORE_BATCH_LIMIT
  ) {
    const chunk = bookmarkIds.slice(start, start + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(firebaseDb);
    for (const bookmarkId of chunk) {
      batch.update(doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId), {
        archivedAt,
      });
    }
    await batch.commit();
  }
}

export async function restoreDeletedBookmarksBatch(
  bookmarks: Bookmark[],
): Promise<void> {
  for (
    let start = 0;
    start < bookmarks.length;
    start += FIRESTORE_BATCH_LIMIT
  ) {
    const chunk = bookmarks.slice(start, start + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(firebaseDb);
    for (const bookmark of chunk) {
      batch.set(doc(firebaseDb, BOOKMARKS_COLLECTION, bookmark.id), {
        userId: bookmark.userId,
        url: bookmark.url,
        normalizedUrl:
          bookmark.normalizedUrl || normalizeBookmarkUrl(bookmark.url),
        title: bookmark.title,
        favicon: bookmark.favicon ?? null,
        description: bookmark.description ?? null,
        tags: normalizeTags(bookmark.tags) ?? [],
        createdAt: bookmark.createdAt,
        archivedAt: bookmark.archivedAt ?? null,
      });
    }
    await batch.commit();
  }
}

export async function getBookmarkById(
  bookmarkId: string,
): Promise<Bookmark | null> {
  const bookmarkRef = doc(firebaseDb, BOOKMARKS_COLLECTION, bookmarkId);
  const snapshot = await getDoc(bookmarkRef);
  if (!snapshot.exists()) {
    return null;
  }
  return toBookmark(snapshot.id, snapshot.data());
}
