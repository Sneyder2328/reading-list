import {
  getStoredUser,
  signInWithEmailPassword,
  signOut as signOutFromExtension,
} from "@/lib/auth";
import {
  archiveBookmark,
  canonicalizeBookmarkUrl,
  deleteBookmark,
  getAllBookmarks,
  getAllUserNormalizedUrls,
  type ImportBookmarkItem,
  importBookmarksBatch,
  isUrlSaved,
  toggleBookmark,
  unarchiveBookmark,
  updateBookmark,
} from "@/lib/firebase";
import "@/lib/env";

const CONTEXT_MENU_ID = "reading-list-save-link";
const WEB_APP_URL = "https://reading.sneyderangulo.com";
const SAVED_URL_CACHE_KEY = "savedUrlCacheV2";
const SAVED_URL_CACHE_USER_ID_KEY = "savedUrlCacheUserIdV2";
const SAVED_URL_CACHE_UPDATED_AT_KEY = "savedUrlCacheUpdatedAtV2";
const CACHE_TTL_MS = 5 * 60 * 1000;

const savedUrlCache = new Set<string>();
let cachedUserId: string | null = null;
let cacheUpdatedAt = 0;

function canonicalUrlKey(url: string): string {
  return canonicalizeBookmarkUrl(url);
}

function getIconPath(isSaved: boolean): Record<string, string> {
  if (isSaved) {
    return {
      16: "icons/icon-saved-16.png",
      32: "icons/icon-saved-32.png",
      48: "icons/icon-saved-48.png",
      128: "icons/icon-saved-128.png",
    };
  }

  return {
    16: "icons/icon-unsaved-16.png",
    32: "icons/icon-unsaved-32.png",
    48: "icons/icon-unsaved-48.png",
    128: "icons/icon-unsaved-128.png",
  };
}

async function updateIcon(tabId: number, isSaved: boolean): Promise<void> {
  await chrome.action.setIcon({
    tabId,
    path: getIconPath(isSaved),
  });
}

async function flashBadge(
  tabId: number,
  text: string,
  color: string,
): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ tabId, color });
  await chrome.action.setBadgeText({ tabId, text });
  setTimeout(() => {
    void chrome.action.setBadgeText({ tabId, text: "" });
  }, 1800);
}

async function persistCache(userId: string): Promise<void> {
  cacheUpdatedAt = Date.now();
  await chrome.storage.local.set({
    [SAVED_URL_CACHE_KEY]: Array.from(savedUrlCache),
    [SAVED_URL_CACHE_USER_ID_KEY]: userId,
    [SAVED_URL_CACHE_UPDATED_AT_KEY]: cacheUpdatedAt,
  });
}

async function restoreCache(userId: string): Promise<boolean> {
  const stored = await chrome.storage.local.get([
    SAVED_URL_CACHE_KEY,
    SAVED_URL_CACHE_USER_ID_KEY,
    SAVED_URL_CACHE_UPDATED_AT_KEY,
  ]);
  const storedUserId = stored[SAVED_URL_CACHE_USER_ID_KEY] as
    | string
    | undefined;
  const cachedUrls = stored[SAVED_URL_CACHE_KEY] as string[] | undefined;
  const updatedAt = stored[SAVED_URL_CACHE_UPDATED_AT_KEY] as
    | number
    | undefined;

  if (
    storedUserId !== userId ||
    !cachedUrls ||
    !updatedAt ||
    Date.now() - updatedAt > CACHE_TTL_MS
  ) {
    return false;
  }

  savedUrlCache.clear();
  for (const url of cachedUrls) {
    savedUrlCache.add(url);
  }
  cachedUserId = userId;
  cacheUpdatedAt = updatedAt;
  return true;
}

async function refreshCacheFromFirestore(userId: string): Promise<void> {
  const bookmarks = await getAllBookmarks(userId);
  savedUrlCache.clear();
  for (const bookmark of bookmarks) {
    savedUrlCache.add(canonicalUrlKey(bookmark.url));
  }
  cachedUserId = userId;
  await persistCache(userId);
}

async function ensureCacheReady(userId: string): Promise<void> {
  if (
    cachedUserId === userId &&
    savedUrlCache.size > 0 &&
    Date.now() - cacheUpdatedAt <= CACHE_TTL_MS
  ) {
    return;
  }

  const restored = await restoreCache(userId);
  if (restored) {
    return;
  }

  await refreshCacheFromFirestore(userId);
}

async function checkIfUrlSaved(url?: string): Promise<boolean> {
  if (!url?.startsWith("http")) {
    return false;
  }

  const user = await getStoredUser();
  if (!user) {
    savedUrlCache.clear();
    cachedUserId = null;
    cacheUpdatedAt = 0;
    return false;
  }

  await ensureCacheReady(user.uid);

  const key = canonicalUrlKey(url);
  if (savedUrlCache.has(key)) {
    return true;
  }

  const remoteValue = await isUrlSaved(user.uid, url);
  if (remoteValue) {
    savedUrlCache.add(key);
    await persistCache(user.uid);
  }
  return remoteValue;
}

async function updateIconForTab(tabId: number, url?: string): Promise<void> {
  const isSaved = await checkIfUrlSaved(url);
  await updateIcon(tabId, isSaved);
}

async function toggleCurrentTabBookmark(tab: chrome.tabs.Tab, tags?: string[]) {
  if (!tab.id || !tab.url) {
    return { ok: false, error: "No active tab URL available" } as const;
  }

  if (!tab.url.startsWith("http://") && !tab.url.startsWith("https://")) {
    return {
      ok: false,
      error: "Only HTTP and HTTPS pages can be saved",
    } as const;
  }

  const user = await getStoredUser();
  if (!user) {
    return { ok: false, error: "Please sign in first" } as const;
  }

  const result = await toggleBookmark(user.uid, tab.url, {
    title: tab.title ?? tab.url,
    favicon: tab.favIconUrl,
    tags,
  });
  const key = canonicalUrlKey(tab.url);

  await ensureCacheReady(user.uid);
  if (result.action === "saved") {
    savedUrlCache.add(key);
  } else {
    savedUrlCache.delete(key);
  }
  await persistCache(user.uid);

  await updateIcon(tab.id, result.action === "saved");
  await flashBadge(
    tab.id,
    result.action === "saved" ? "✓" : "−",
    result.action === "saved" ? "#10b981" : "#52525b",
  );
  return { ok: true, result } as const;
}

chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.create({
    id: CONTEXT_MENU_ID,
    title: "Save to Reading List",
    contexts: ["page"],
  });
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  await updateIconForTab(tabId, tab.url);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" || changeInfo.url) {
    await updateIconForTab(tabId, changeInfo.url ?? tab.url);
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab) {
    return;
  }

  await toggleCurrentTabBookmark(tab);
});

chrome.action.onClicked.addListener(async (tab) => {
  await toggleCurrentTabBookmark(tab);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-save-current-tab") {
    return;
  }

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (tab) {
    await toggleCurrentTabBookmark(tab);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const run = async () => {
    if (message.type === "GET_POPUP_STATE") {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      const user = await getStoredUser();
      const currentUrl = tab?.url ?? null;
      const isSupportedUrl = Boolean(
        currentUrl &&
          (currentUrl.startsWith("http://") ||
            currentUrl.startsWith("https://")),
      );

      let currentBookmark = null;
      let recent: Awaited<ReturnType<typeof getAllBookmarks>> = [];

      if (user) {
        const allBookmarks = await getAllBookmarks(user.uid);
        savedUrlCache.clear();
        for (const bookmark of allBookmarks) {
          savedUrlCache.add(canonicalUrlKey(bookmark.url));
        }
        cachedUserId = user.uid;
        await persistCache(user.uid);

        recent = allBookmarks
          .filter((bookmark) => bookmark.archivedAt === null)
          .slice(0, 12);

        if (isSupportedUrl && currentUrl) {
          const currentKey = canonicalUrlKey(currentUrl);
          currentBookmark =
            allBookmarks.find(
              (bookmark) => canonicalUrlKey(bookmark.url) === currentKey,
            ) ?? null;
        }
      }

      const saved = currentBookmark !== null;
      const isArchived =
        currentBookmark !== null && currentBookmark.archivedAt !== null;

      if (tab?.id && isSupportedUrl) {
        await updateIcon(tab.id, saved);
      }

      return {
        ok: true,
        payload: {
          user,
          currentUrl,
          currentTitle: tab?.title ?? null,
          currentFavicon: tab?.favIconUrl ?? null,
          currentTabId: tab?.id ?? null,
          isSupportedUrl,
          isSaved: saved,
          isArchived,
          currentBookmark,
          recent,
        },
      };
    }

    if (message.type === "TOGGLE_CURRENT_TAB") {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab) {
        return { ok: false, error: "No active tab found" };
      }
      const rawTags = (message as { tags?: unknown }).tags;
      const tags = Array.isArray(rawTags)
        ? rawTags.filter((tag): tag is string => typeof tag === "string")
        : undefined;
      return toggleCurrentTabBookmark(tab, tags);
    }

    if (message.type === "DELETE_BOOKMARK") {
      await deleteBookmark(message.bookmarkId as string);
      const user = await getStoredUser();
      if (user) {
        await refreshCacheFromFirestore(user.uid);
      }
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tab?.id) {
        await updateIconForTab(tab.id, tab.url);
      }
      return { ok: true };
    }

    if (message.type === "ARCHIVE_BOOKMARK") {
      await archiveBookmark(message.bookmarkId as string);
      const user = await getStoredUser();
      if (user) {
        await refreshCacheFromFirestore(user.uid);
      }
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tab?.id) {
        await updateIconForTab(tab.id, tab.url);
      }
      return { ok: true };
    }

    if (message.type === "UNARCHIVE_BOOKMARK") {
      await unarchiveBookmark(message.bookmarkId as string);
      const user = await getStoredUser();
      if (user) {
        await refreshCacheFromFirestore(user.uid);
      }
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tab?.id) {
        await updateIconForTab(tab.id, tab.url);
      }
      return { ok: true };
    }

    if (message.type === "UPDATE_BOOKMARK_TAGS") {
      const { bookmarkId, tags } = message as {
        bookmarkId?: unknown;
        tags?: unknown;
      };
      if (typeof bookmarkId !== "string" || !Array.isArray(tags)) {
        return { ok: false, error: "Invalid bookmarkId or tags payload" };
      }
      const cleanTags = tags.filter(
        (tag): tag is string => typeof tag === "string",
      );
      await updateBookmark(bookmarkId, { tags: cleanTags });
      return { ok: true };
    }

    if (message.type === "SIGN_IN_EMAIL_PASSWORD") {
      const { email, password } = message as {
        email?: unknown;
        password?: unknown;
      };

      if (typeof email !== "string" || typeof password !== "string") {
        return { ok: false, error: "Email and password are required" };
      }

      const user = await signInWithEmailPassword(email, password);
      await refreshCacheFromFirestore(user.uid);
      return { ok: true, payload: user };
    }

    if (message.type === "SIGN_OUT") {
      await signOutFromExtension();
      savedUrlCache.clear();
      cachedUserId = null;
      cacheUpdatedAt = 0;
      await chrome.storage.local.remove([
        SAVED_URL_CACHE_KEY,
        SAVED_URL_CACHE_USER_ID_KEY,
        SAVED_URL_CACHE_UPDATED_AT_KEY,
      ]);
      return { ok: true };
    }

    if (message.type === "GET_EXISTING_URLS") {
      const user = await getStoredUser();
      if (!user) {
        return { ok: false, error: "Please sign in first" };
      }

      const urls = await getAllUserNormalizedUrls(user.uid);
      return { ok: true, payload: urls };
    }

    if (message.type === "IMPORT_BOOKMARKS") {
      const user = await getStoredUser();
      if (!user) {
        return { ok: false, error: "Please sign in first" };
      }

      const { items, deleteFromChrome } = message as {
        items?: unknown;
        deleteFromChrome?: unknown;
      };

      if (!Array.isArray(items)) {
        return { ok: false, error: "Invalid bookmark items payload" };
      }

      const result = await importBookmarksBatch(
        user.uid,
        items as ImportBookmarkItem[],
      );

      if (result.importedNormalizedUrls.length > 0) {
        await ensureCacheReady(user.uid);
        for (const normalizedUrl of result.importedNormalizedUrls) {
          savedUrlCache.add(canonicalUrlKey(normalizedUrl));
        }
        await persistCache(user.uid);
      }

      let deletedFromChrome = 0;
      let chromeDeleteFailed = 0;

      if (deleteFromChrome === true && result.importedChromeIds.length > 0) {
        for (const chromeId of result.importedChromeIds) {
          try {
            await chrome.bookmarks.remove(chromeId);
            deletedFromChrome += 1;
          } catch {
            chromeDeleteFailed += 1;
          }
        }
      }

      return {
        ok: true,
        payload: {
          imported: result.imported,
          skippedDuplicates: result.skippedDuplicates,
          failed: result.failed,
          deletedFromChrome,
          chromeDeleteFailed,
        },
      };
    }

    if (message.type === "OPEN_WEB_APP") {
      const path =
        typeof (message as { path?: unknown }).path === "string"
          ? (message as { path: string }).path
          : "";
      const url = new URL(path, WEB_APP_URL).toString();
      await chrome.tabs.create({ url });
      return { ok: true };
    }

    return { ok: false, error: "Unknown message type" };
  };

  run()
    .then((result) => sendResponse(result))
    .catch((error: unknown) => {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Unexpected error",
      });
    });

  return true;
});
