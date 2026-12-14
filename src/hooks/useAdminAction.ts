import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Runs an admin write, toasts the result, and refreshes the listed queries. */
export function useAdminAction<T>(fn: (v: T) => Promise<unknown>, success: string, keys: string[], after?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { toast.success(success); keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })); after?.(); },
    onError: (e: Error) => toast.error(e.message),
  });
}
