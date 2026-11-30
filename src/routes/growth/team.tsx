import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/growth/db";
import { errorMessage, shortDate } from "@/lib/growth/format";
import { useProfiles } from "@/lib/growth/queries";
import { PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import type { AppRole } from "@/lib/growth/types";
import {
  Empty,
  ErrorNote,
  Field,
  Loading,
  NativeSelect,
  Note,
  PageHeader,
  Panel,
} from "@/components/growth/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/growth/team")({
  head: () => ({ meta: [{ title: "Team — Growth Command Center" }] }),
  component: TeamPage,
});

const ROLES: { value: AppRole; label: string; can: string }[] = [
  { value: "admin", label: "Admin", can: "everything, including targets and team" },
  { value: "marketing", label: "Marketing", can: "campaigns, results, CSV import, tasks" },
  { value: "finance", label: "Finance", can: "budget, expenses, tasks" },
  { value: "viewer", label: "Viewer", can: "read only and the AI analyst" },
];

function TeamPage() {
  const { has, session } = useGrowthAuth();
  const qc = useQueryClient();
  const profiles = useProfiles();
  const [invite, setInvite] = useState<{ email: string; role: AppRole }>({
    email: "",
    role: "viewer",
  });

  const invites = useQuery({
    queryKey: ["growth", "invites"],
    queryFn: async () => {
      const { data, error } = await db
        .from("team_invites")
        .select("email, role, created_at, accepted_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as {
        email: string;
        role: AppRole;
        created_at: string;
        accepted_at: string | null;
      }[];
    },
  });
  const roles = useQuery({
    queryKey: ["growth", "user-roles"],
    queryFn: async () => {
      const { data, error } = await db.from("user_roles").select("id, user_id, role");
      if (error) throw error;
      return data as { id: string; user_id: string; role: AppRole }[];
    },
  });

  const done = (msg: string) => () => {
    toast.success(msg);
    qc.invalidateQueries({ queryKey: ["growth"] });
  };
  const fail = (e: unknown) => toast.error(errorMessage(e));

  const addInvite = useMutation({
    mutationFn: async () => {
      const email = invite.email.trim().toLowerCase();
      const { error } = await db.from("team_invites").insert({ email, role: invite.role });
      if (error) throw error.code === "23505" ? new Error(`${email} is already invited.`) : error;
    },
    onSuccess: () => {
      done("Invite added. They can now create an account with this e-mail.")();
      setInvite({ email: "", role: "viewer" });
    },
    onError: fail,
  });
  const revoke = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await db.from("team_invites").delete().eq("email", email);
      if (error) throw error;
    },
    onSuccess: done("Invite removed"),
    onError: fail,
  });
  const addRole = useMutation({
    mutationFn: async ({ user_id, role }: { user_id: string; role: AppRole }) => {
      const { error } = await db.from("user_roles").insert({ user_id, role });
      if (error) throw error.code === "23505" ? new Error("They already have this role.") : error;
    },
    onSuccess: done("Role added"),
    onError: fail,
  });
  const removeRole = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("user_roles").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: done("Role removed"),
    onError: fail,
  });

  if (!has(...PERMISSIONS.manageTeam)) return <Note>Only admins can manage the team.</Note>;

  return (
    <div>
      <PageHeader
        title="Team"
        description="Sign-up is invite-only: an account can only be created for an invited e-mail, and it receives the invited role."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Invite a team member">
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              addInvite.mutate();
            }}
          >
            <Field label="E-mail">
              <Input
                type="email"
                required
                value={invite.email}
                onChange={(e) => setInvite({ ...invite, email: e.target.value })}
              />
            </Field>
            <Field label="Role">
              <NativeSelect
                value={invite.role}
                onChange={(e) => setInvite({ ...invite, role: e.target.value as AppRole })}
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}: {r.can}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Button type="submit" className="justify-self-start" disabled={addInvite.isPending}>
              Add invite
            </Button>
            <p className="text-xs text-muted-foreground">
              No e-mail is sent. Share the dashboard link and ask them to choose “Create one” on the
              sign-in page.
            </p>
          </form>
        </Panel>
        <Panel title="Invites">
          {invites.error ? <ErrorNote error={invites.error} /> : null}
          {invites.isLoading ? (
            <Loading />
          ) : !invites.data?.length ? (
            <Empty>No invites.</Empty>
          ) : (
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {invites.data.map((i) => (
                  <TableRow key={i.email}>
                    <TableCell className="break-all">{i.email}</TableCell>
                    <TableCell className="capitalize">{i.role}</TableCell>
                    <TableCell className="text-xs">
                      {i.accepted_at ? `Joined ${shortDate(i.accepted_at)}` : "Pending"}
                    </TableCell>
                    <TableCell className="text-right">
                      {!i.accepted_at ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove invite for ${i.email}`}
                          onClick={() => revoke.mutate(i.email)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
        <Panel
          title="Members and roles"
          className="lg:col-span-2"
          description="Removing someone's last role removes their access. The last admin cannot be removed."
        >
          {profiles.isLoading || roles.isLoading ? (
            <Loading />
          ) : (
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Add role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(profiles.data ?? []).map((p) => {
                  const mine = (roles.data ?? []).filter((r) => r.user_id === p.id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="break-all">
                        {p.display_name || p.email}
                        {p.id === session?.user.id ? (
                          <span className="ml-1 text-xs text-muted-foreground">(you)</span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {mine.length ? (
                            mine.map((r) => (
                              <span
                                key={r.id}
                                className="inline-flex items-center gap-1 rounded border bg-secondary px-2 py-0.5 text-xs capitalize"
                              >
                                {r.role}
                                <button
                                  type="button"
                                  aria-label={`Remove ${r.role} role`}
                                  className="text-muted-foreground hover:text-destructive"
                                  onClick={() => removeRole.mutate(r.id)}
                                >
                                  ×
                                </button>
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">No access</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <NativeSelect
                          aria-label="Add role"
                          className="h-8 w-36 text-xs"
                          value=""
                          onChange={(e) =>
                            e.target.value &&
                            addRole.mutate({ user_id: p.id, role: e.target.value as AppRole })
                          }
                        >
                          <option value="">Add…</option>
                          {ROLES.filter((r) => !mine.some((m) => m.role === r.value)).map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </NativeSelect>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </div>
  );
}
