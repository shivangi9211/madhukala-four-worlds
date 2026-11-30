import { useQuery } from "@tanstack/react-query";
import { db } from "./db";
import type { Campaign, Profile } from "./types";

// Every query key starts with "growth" so one invalidation refreshes all analytics after a change.

export function useCampaigns() {
  return useQuery({
    queryKey: ["growth", "campaigns"],
    queryFn: async () => {
      const { data, error } = await db.from("campaigns").select("*").order("name");
      if (error) throw error;
      return data as Campaign[];
    },
  });
}

export function useProfiles() {
  return useQuery({
    queryKey: ["growth", "profiles"],
    queryFn: async () => {
      const { data, error } = await db
        .from("profiles")
        .select("id, email, display_name")
        .order("email");
      if (error) throw error;
      return data as Profile[];
    },
  });
}
