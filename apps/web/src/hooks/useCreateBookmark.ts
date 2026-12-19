import {
  type CreateBookmarkInput,
  createBookmark,
} from "@reading-list/firebase";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { queryKeys } from "@/hooks/queryKeys";

export function useCreateBookmark() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateBookmarkInput) => {
      if (!user) {
        throw new Error("You must be signed in to add a bookmark");
      }
      return createBookmark(user.uid, input);
    },
    onSuccess: async () => {
      if (!user) {
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.bookmarks(user.uid),
      });
    },
  });
}
