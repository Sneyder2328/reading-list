import {
  archiveBookmarksBatch,
  type Bookmark,
  deleteBookmarksBatch,
  restoreDeletedBookmarksBatch,
  unarchiveBookmarksBatch,
} from "@reading-list/firebase";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { queryKeys } from "@/hooks/queryKeys";

export function useArchiveBulkActions() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const invalidateBoth = async () => {
    if (!user) {
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.bookmarks(user.uid),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.archivedBookmarks(user.uid),
      }),
    ]);
  };

  const bulkDelete = useMutation({
    mutationFn: async (bookmarkIds: string[]) =>
      deleteBookmarksBatch(bookmarkIds),
    onMutate: async (bookmarkIds: string[]) => {
      if (!user) {
        return null;
      }
      const archivedKey = queryKeys.archivedBookmarks(user.uid);
      await queryClient.cancelQueries({ queryKey: archivedKey });
      const previousArchived =
        queryClient.getQueryData<Bookmark[]>(archivedKey) ?? [];
      const idSet = new Set(bookmarkIds);
      queryClient.setQueryData<Bookmark[]>(
        archivedKey,
        previousArchived.filter((bookmark) => !idSet.has(bookmark.id)),
      );
      return { previousArchived };
    },
    onError: (_error, _bookmarkIds, context) => {
      if (!user || !context) {
        return;
      }
      queryClient.setQueryData(
        queryKeys.archivedBookmarks(user.uid),
        context.previousArchived,
      );
    },
    onSuccess: invalidateBoth,
  });

  const bulkRestore = useMutation({
    mutationFn: async (bookmarkIds: string[]) =>
      unarchiveBookmarksBatch(bookmarkIds),
    onMutate: async (bookmarkIds: string[]) => {
      if (!user) {
        return null;
      }
      const archivedKey = queryKeys.archivedBookmarks(user.uid);
      await queryClient.cancelQueries({ queryKey: archivedKey });
      const previousArchived =
        queryClient.getQueryData<Bookmark[]>(archivedKey) ?? [];
      const idSet = new Set(bookmarkIds);
      queryClient.setQueryData<Bookmark[]>(
        archivedKey,
        previousArchived.filter((bookmark) => !idSet.has(bookmark.id)),
      );
      return { previousArchived };
    },
    onError: (_error, _bookmarkIds, context) => {
      if (!user || !context) {
        return;
      }
      queryClient.setQueryData(
        queryKeys.archivedBookmarks(user.uid),
        context.previousArchived,
      );
    },
    onSuccess: invalidateBoth,
  });

  const bulkArchive = useMutation({
    mutationFn: async (bookmarkIds: string[]) =>
      archiveBookmarksBatch(bookmarkIds),
    onSuccess: invalidateBoth,
  });

  const restoreDeleted = useMutation({
    mutationFn: async (bookmarks: Bookmark[]) =>
      restoreDeletedBookmarksBatch(bookmarks),
    onSuccess: invalidateBoth,
  });

  return {
    bulkDelete,
    bulkRestore,
    bulkArchive,
    restoreDeleted,
  };
}
