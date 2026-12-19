import {
  type ImportBookmarkItem,
  importBookmarksBatch,
  replaceAllBookmarks,
} from "@reading-list/firebase";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { queryKeys } from "@/hooks/queryKeys";

export type ImportMode = "merge" | "replace";

export interface ImportBookmarksMutationInput {
  items: ImportBookmarkItem[];
  mode: ImportMode;
}

export function useImportBookmarks() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ items, mode }: ImportBookmarksMutationInput) => {
      if (!user) {
        throw new Error("You must be signed in to import bookmarks");
      }
      if (mode === "replace") {
        return replaceAllBookmarks(user.uid, items);
      }
      const result = await importBookmarksBatch(user.uid, items);
      return { ...result, deleted: 0 };
    },
    onSuccess: async () => {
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
    },
  });
}
