import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { db } from "./db";
import type { AppRole } from "./types";

interface GrowthAuth {
  session: Session | null;
  loading: boolean;
  roles: AppRole[];
  rolesLoading: boolean;
  has: (...roles: AppRole[]) => boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<GrowthAuth | null>(null);

export function GrowthAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);

  useEffect(() => {
    let active = true;
    db.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = db.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) {
      setRoles([]);
      return;
    }
    let active = true;
    setRolesLoading(true);
    db.from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .then(({ data }) => {
        if (!active) return;
        setRoles(((data ?? []) as { role: AppRole }[]).map((r) => r.role));
        setRolesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const value: GrowthAuth = {
    session,
    loading,
    roles,
    rolesLoading,
    has: (...wanted) => wanted.some((r) => roles.includes(r)),
    signOut: async () => {
      await db.auth.signOut();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGrowthAuth(): GrowthAuth {
  const value = useContext(Ctx);
  if (!value) throw new Error("useGrowthAuth must be used inside GrowthAuthProvider");
  return value;
}

/** Who may do what. Mirrors the Row Level Security policies in the SQL. */
export const PERMISSIONS = {
  editCampaigns: ["admin", "marketing"],
  deleteCampaigns: ["admin"],
  editTasks: ["admin", "marketing", "finance"],
  deleteTasks: ["admin"],
  editBudget: ["admin", "finance"],
  editTargets: ["admin"],
  manageTeam: ["admin"],
} as const satisfies Record<string, readonly AppRole[]>;
