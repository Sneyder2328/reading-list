export { firebaseApp, firebaseAuth, firebaseDb } from "./app";
export {
  getCurrentUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailPassword,
  signInWithGoogle,
  signOut,
  signUpWithEmailPassword,
} from "./auth";
export { getFirebaseConfig } from "./config";

export {
  archiveBookmark,
  archiveBookmarksBatch,
  createBookmark,
  deleteBookmark,
  deleteBookmarksBatch,
  findBookmarkByUrl,
  getAllBookmarks,
  getAllUserNormalizedUrls,
  getArchivedBookmarks,
  getBookmarkById,
  getBookmarks,
  getRecentBookmarks,
  importBookmarksBatch,
  isUrlSaved,
  replaceAllBookmarks,
  restoreDeletedBookmarksBatch,
  toggleBookmark,
  unarchiveBookmark,
  unarchiveBookmarksBatch,
  updateBookmark,
} from "./firestore";

export type {
  AuthUser,
  Bookmark,
  CreateBookmarkInput,
  ImportBookmarkItem,
  ImportBookmarksResult,
  ReplaceBookmarksResult,
  UpdateBookmarkInput,
} from "./types";
export { canonicalizeBookmarkUrl, normalizeBookmarkUrl } from "./url";
