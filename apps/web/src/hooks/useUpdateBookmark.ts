import {
  type UpdateBookmarkInput,
  updateBookmark,
} from "@reading-list/firebase";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { queryKeys } from "@/hooks/queryKeys";

export interface UpdateBookmarkMutationInput {
  bookmarkId: string;
  data: UpdateBookmarkInput;
}

export function useUpdateBookmark() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookmarkId, data }: UpdateBookmarkMutationInput) =>
      updateBookmark(bookmarkId, data),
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
