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
  createBookmark,
  deleteBookmark,
  getAllBookmarks,
  getAllUserNormalizedUrls,
  getArchivedBookmarks,
  getBookmarkById,
  getBookmarks,
  getRecentBookmarks,
  importBookmarksBatch,
  isUrlSaved,
  replaceAllBookmarks,
  toggleBookmark,
  unarchiveBookmark,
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
export { normalizeBookmarkUrl } from "./url";
