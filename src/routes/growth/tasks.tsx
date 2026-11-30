import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/growth/db";
import { errorMessage, shortDate, todayIST } from "@/lib/growth/format";
import { useCampaigns, useProfiles } from "@/lib/growth/queries";
import { PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import type { Task, TaskPriority, TaskStatus } from "@/lib/growth/types";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/growth/tasks")({
  head: () => ({ meta: [{ title: "Tasks — Growth Command Center" }] }),
  component: TasksPage,
});

const STATUS: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "blocked", label: "Blocked" },
  { value: "done", label: "Done" },
];
const PRIORITY: TaskPriority[] = ["high", "medium", "low"];
const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

function TasksPage() {
  const { has } = useGrowthAuth();
  const canEdit = has(...PERMISSIONS.editTasks);
  const canDelete = has(...PERMISSIONS.deleteTasks);
  const qc = useQueryClient();
  const campaigns = useCampaigns();
  const profiles = useProfiles();
  const [filter, setFilter] = useState<{ status: string; campaign: string }>({
    status: "open",
    campaign: "",
  });
  const [editing, setEditing] = useState<Partial<Task> | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);

  const tasks = useQuery({
    queryKey: ["growth", "tasks", "all"],
    queryFn: async () => {
      const { data, error } = await db
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Task[];
    },
  });
  const campaignName = useMemo(
    () => new Map((campaigns.data ?? []).map((c) => [c.id, c.name])),
    [campaigns.data],
  );
  const person = useMemo(
    () =>
      new Map((profiles.data ?? []).map((p) => [p.id, p.display_name || p.email || "Team member"])),
    [profiles.data],
  );
  const today = todayIST();

  const visible = (tasks.data ?? [])
    .filter((t) =>
      filter.status === "open"
        ? t.status !== "done"
        : filter.status === "all"
          ? true
          : t.status === filter.status,
    )
    .filter((t) => !filter.campaign || t.campaign_id === filter.campaign)
    .sort(
      (a, b) =>
        Number(a.status === "done") - Number(b.status === "done") ||
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"),
    );

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TaskStatus }) => {
      const { error } = await db.from("tasks").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["growth"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Task deleted");
      qc.invalidateQueries({ queryKey: ["growth"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const counts = STATUS.map((s) => ({
    ...s,
    n: (tasks.data ?? []).filter((t) => t.status === s.value).length,
  }));
  const overdue = (tasks.data ?? []).filter(
    (t) => t.status !== "done" && t.due_date && t.due_date < today,
  ).length;

  return (
    <div>
      <PageHeader
        title="Tasks"
        description="Action items with owners, deadlines and linked campaigns. Tasks proposed by the AI analyst appear here once you confirm them."
        actions={
          canEdit ? (
            <Button size="sm" onClick={() => setEditing({ status: "todo", priority: "medium" })}>
              <Plus className="mr-1 h-4 w-4" /> New task
            </Button>
          ) : null
        }
      />
      {!canEdit ? (
        <Note className="mb-4">
          Your role can view tasks. Admin, marketing and finance roles can change them.
        </Note>
      ) : null}
      <div className="mb-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
        {counts.map((c) => (
          <span key={c.value} className="rounded border bg-card px-2 py-1">
            {c.label}: <strong className="text-foreground">{c.n}</strong>
          </span>
        ))}
        <span
          className={`rounded border px-2 py-1 ${overdue ? "border-destructive/40 bg-destructive/5 text-destructive" : "bg-card"}`}
        >
          Overdue: <strong>{overdue}</strong>
        </span>
      </div>
      <Panel
        actions={
          <div className="flex flex-wrap gap-2">
            <NativeSelect
              aria-label="Filter by status"
              className="h-8 w-40"
              value={filter.status}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}
            >
              <option value="open">Open (not done)</option>
              <option value="all">All</option>
              {STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Filter by campaign"
              className="h-8 w-48"
              value={filter.campaign}
              onChange={(e) => setFilter({ ...filter, campaign: e.target.value })}
            >
              <option value="">All campaigns</option>
              {(campaigns.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        }
        title={`${visible.length} task${visible.length === 1 ? "" : "s"}`}
      >
        {tasks.error ? <ErrorNote error={tasks.error} /> : null}
        {tasks.isLoading ? (
          <Loading />
        ) : !visible.length ? (
          <Empty>No tasks match this filter.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[860px] text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((t) => {
                  const late = t.status !== "done" && t.due_date && t.due_date < today;
                  return (
                    <TableRow key={t.id} className={t.status === "done" ? "opacity-60" : undefined}>
                      <TableCell className="max-w-[360px]">
                        <div className="font-medium">{t.title}</div>
                        {t.description ? (
                          <div className="line-clamp-2 text-xs text-muted-foreground">
                            {t.description}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs">
                        {t.campaign_id ? (campaignName.get(t.campaign_id) ?? "—") : "—"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {t.assignee_id
                          ? (person.get(t.assignee_id) ?? "Team member")
                          : "Unassigned"}
                      </TableCell>
                      <TableCell className="text-xs capitalize">
                        <span
                          className={t.priority === "high" ? "font-medium text-primary" : undefined}
                        >
                          {t.priority}
                        </span>
                      </TableCell>
                      <TableCell
                        className={`whitespace-nowrap text-xs ${late ? "font-medium text-destructive" : ""}`}
                      >
                        {shortDate(t.due_date)}
                        {late ? " · overdue" : ""}
                      </TableCell>
                      <TableCell>
                        <NativeSelect
                          aria-label={`Status of ${t.title}`}
                          className="h-8 w-36 text-xs"
                          disabled={!canEdit}
                          value={t.status}
                          onChange={(e) =>
                            setStatus.mutate({ id: t.id, status: e.target.value as TaskStatus })
                          }
                        >
                          {STATUS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </NativeSelect>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {canEdit ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${t.title}`}
                            onClick={() => setEditing(t)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${t.title}`}
                            onClick={() => setDeleting(t)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
      {editing ? (
        <TaskDialog key={editing.id ?? "new"} initial={editing} onClose={() => setEditing(null)} />
      ) : null}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleting?.title}” will be permanently deleted. This cannot be undone; marking it
              done keeps the record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove.mutate(deleting.id)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function TaskDialog({ initial, onClose }: { initial: Partial<Task>; onClose: () => void }) {
  const qc = useQueryClient();
  const campaigns = useCampaigns();
  const profiles = useProfiles();
  const [f, setF] = useState({
    title: initial.title ?? "",
    description: initial.description ?? "",
    status: initial.status ?? "todo",
    priority: initial.priority ?? "medium",
    due_date: initial.due_date ?? "",
    campaign_id: initial.campaign_id ?? "",
    assignee_id: initial.assignee_id ?? "",
  });
  const set =
    (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setF({ ...f, [k]: e.target.value });
  const save = useMutation({
    mutationFn: async () => {
      const row = {
        title: f.title.trim(),
        description: f.description.trim() || null,
        status: f.status,
        priority: f.priority,
        due_date: f.due_date || null,
        campaign_id: f.campaign_id || null,
        assignee_id: f.assignee_id || null,
      };
      const res = initial.id
        ? await db.from("tasks").update(row).eq("id", initial.id)
        : await db.from("tasks").insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      toast.success(initial.id ? "Task saved" : "Task created");
      qc.invalidateQueries({ queryKey: ["growth"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial.id ? "Edit task" : "New task"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="sm:col-span-2">
            <Field label="Title">
              <Input required maxLength={200} value={f.title} onChange={set("title")} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Description">
              <Textarea
                maxLength={2000}
                rows={3}
                value={f.description}
                onChange={set("description")}
              />
            </Field>
          </div>
          <Field label="Campaign">
            <NativeSelect value={f.campaign_id} onChange={set("campaign_id")}>
              <option value="">None</option>
              {(campaigns.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Owner">
            <NativeSelect value={f.assignee_id} onChange={set("assignee_id")}>
              <option value="">Unassigned</option>
              {(profiles.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name || p.email}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Priority">
            <NativeSelect value={f.priority} onChange={set("priority")}>
              {PRIORITY.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Due date">
            <Input type="date" value={f.due_date} onChange={set("due_date")} />
          </Field>
          <Field label="Status">
            <NativeSelect value={f.status} onChange={set("status")}>
              {STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
