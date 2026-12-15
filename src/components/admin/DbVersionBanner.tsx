import { useQuery } from "@tanstack/react-query";
import { fetchDbVersion, REQUIRED_DB_VERSION } from "@/lib/admin-api";

/** Warns admins when the database is behind the app, because imports could then overwrite stats. */
export default function DbVersionBanner() {
  const q = useQuery({ queryKey: ["dbv"], queryFn: fetchDbVersion, staleTime: 5 * 60_000 });
  if (q.isLoading || (q.data != null && q.data >= REQUIRED_DB_VERSION)) return null;
  return (
    <div role="alert" className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
      <b>Your database needs the latest team-management update.</b> Team stats, captain assignments, and squad editing need the new columns.
      In Supabase’s SQL editor, run <code>009_team_management.sql</code>, then reload this page.
    </div>
  );
}
