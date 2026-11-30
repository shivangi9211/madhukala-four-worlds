import { useEffect, useState } from "react";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import {
  BarChart3,
  Bot,
  IndianRupee,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  Users,
  X,
} from "lucide-react";
import { GrowthAuthProvider, PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import { LoginScreen } from "@/components/growth/login";
import { PeriodProvider } from "@/components/growth/period";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Private team area. Rendered only in the browser (the session lives there),
// kept out of search engines, and gated by sign-in plus database roles.
export const Route = createFileRoute("/growth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Growth Command Center — MADHUKALA" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: GrowthLayout,
});

function GrowthLayout() {
  useEffect(() => {
    document.documentElement.classList.add("growth-app");
    return () => document.documentElement.classList.remove("growth-app");
  }, []);
  return (
    <GrowthAuthProvider>
      <Gate />
      <Toaster position="bottom-right" />
    </GrowthAuthProvider>
  );
}

function Gate() {
  const { session, loading, roles, rolesLoading, signOut } = useGrowthAuth();
  if (loading) return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  if (!session) return <LoginScreen />;
  if (rolesLoading)
    return <div className="p-8 text-sm text-muted-foreground">Checking access…</div>;
  if (!roles.length)
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="max-w-sm rounded-lg border bg-card p-6 text-sm">
          <h1 className="text-lg font-semibold">No access yet</h1>
          <p className="mt-2 text-muted-foreground">
            Your account ({session.user.email}) has no Growth Command Center role. Ask an admin to
            invite you.
          </p>
          <Button className="mt-4" variant="secondary" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    );
  return (
    <PeriodProvider>
      <Shell />
    </PeriodProvider>
  );
}

const NAV = [
  { to: "/growth", label: "Dashboard", icon: BarChart3, exact: true },
  { to: "/growth/campaigns", label: "Campaigns", icon: Megaphone },
  { to: "/growth/tasks", label: "Tasks", icon: ListChecks },
  { to: "/growth/budget", label: "Budget", icon: IndianRupee },
  { to: "/growth/analyst", label: "AI Analyst", icon: Bot },
] as const;

function Shell() {
  const { session, roles, has, signOut } = useGrowthAuth();
  const [open, setOpen] = useState(false);
  const items = [
    ...NAV,
    ...(has(...PERMISSIONS.manageTeam)
      ? [{ to: "/growth/team", label: "Team", icon: Users, exact: false } as const]
      : []),
  ];

  const nav = (
    <nav className="grid gap-1" aria-label="Growth Command Center">
      {items.map(({ to, label, icon: Icon, ...rest }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: "exact" in rest && rest.exact }}
          onClick={() => setOpen(false)}
          className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          activeProps={{ className: "bg-secondary !text-foreground font-medium" }}
        >
          <Icon className="h-4 w-4" />
          {label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur lg:hidden">
        <span className="text-sm font-semibold">Growth Command Center</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </header>
      {open ? <div className="border-b bg-card p-3 lg:hidden">{nav}</div> : null}
      <div className="flex">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-card p-4 lg:flex">
          <div className="mb-6 px-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              MADHUKALA
            </p>
            <p className="text-sm font-semibold">Growth Command Center</p>
          </div>
          {nav}
          <div className="mt-auto grid gap-2 border-t px-3 pt-4 text-xs text-muted-foreground">
            <span className="truncate" title={session?.user.email ?? ""}>
              {session?.user.email}
            </span>
            <span>Role: {roles.join(", ")}</span>
            <Button
              variant="ghost"
              size="sm"
              className="justify-start px-0 text-xs"
              onClick={signOut}
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
        </aside>
        <main className={cn("min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8")}>
          <Outlet />
          <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground lg:hidden">
            <span>
              {session?.user.email} · {roles.join(", ")}
            </span>
            <Button variant="ghost" size="sm" className="text-xs" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </main>
      </div>
    </div>
  );
}
