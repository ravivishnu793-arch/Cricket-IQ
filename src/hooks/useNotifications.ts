import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import type { AppNotification } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const map = (r: any): AppNotification => ({ id: r.id, title: r.title, message: r.message ?? "", type: r.type, read: r.read, createdAt: r.created_at });

export function useNotifications() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["notifications", user?.id];

  const q = useQuery({
    queryKey: key, enabled: !!user && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!.from("notifications").select("*").eq("user_id", user!.id).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []).map(map);
    },
  });

  // Realtime: new rows for this user -> toast + refresh.
  useEffect(() => {
    if (!supabase || !user) return;
    const ch = supabase.channel(`notifications:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, (payload: any) => {
        if (payload.eventType === "INSERT") toast(payload.new.title, { description: payload.new.message });
        qc.invalidateQueries({ queryKey: ["notifications", user.id] });
      })
      .subscribe();
    return () => { supabase!.removeChannel(ch); };
  }, [user?.id, qc]);

  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const items = q.data ?? [];
  return {
    items, unread: items.filter((n) => !n.read).length, loading: q.isLoading,
    markOne: async (id: string) => { await supabase?.from("notifications").update({ read: true }).eq("id", id); refresh(); },
    markAll: async () => { await supabase?.from("notifications").update({ read: true }).eq("user_id", user!.id).eq("read", false); refresh(); },
    clearAll: async () => { await supabase?.from("notifications").delete().eq("user_id", user!.id); refresh(); },
  };
}
