import { useQuery } from "@tanstack/react-query";
import { fetchAliases, fetchAnnouncements, fetchForm, fetchMatches, fetchPlayers, fetchScorecard, fetchTeams } from "@/lib/api";
import type { PlayerStats } from "@/lib/types";

export const usePlayers = () => useQuery({ queryKey: ["players"], queryFn: fetchPlayers });
export const useTeams = () => useQuery({ queryKey: ["teams"], queryFn: fetchTeams });
export const useMatches = () => useQuery({ queryKey: ["matches"], queryFn: fetchMatches });
export const useScorecard = (id: string | null) =>
  useQuery({ queryKey: ["scorecard", id], queryFn: () => fetchScorecard(id!), enabled: !!id });
export const useForm = (p: PlayerStats | null) =>
  useQuery({ queryKey: ["form", p?.id], queryFn: () => fetchForm(p!), enabled: !!p });
export const useAnnouncements = () => useQuery({ queryKey: ["announcements"], queryFn: fetchAnnouncements });
export const useAliases = () => useQuery({ queryKey: ["aliases"], queryFn: fetchAliases });
