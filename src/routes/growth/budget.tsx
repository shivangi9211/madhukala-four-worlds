import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { db, fetchKpis } from "@/lib/growth/db";
import { errorMessage, inr, pct, shortDate, todayIST } from "@/lib/growth/format";
import { ratio } from "@/lib/growth/metrics";
import { useCampaigns } from "@/lib/growth/queries";
import { PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import { BUDGET_CATEGORIES, type BudgetLine, type Expense } from "@/lib/growth/types";
import { PeriodPicker, usePeriod } from "@/components/growth/period";
import {
  Empty,
  ErrorNote,
  Field,
  Loading,
  NativeSelect,
  Note,
  PageHeader,
  Panel,
  Stat,
} from "@/components/growth/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

export const Route = createFileRoute("/growth/budget")({
  head: () => ({ meta: [{ title: "Budget — Growth Command Center" }] }),
  component: BudgetPage,
});

function BudgetPage() {
  const { has } = useGrowthAuth();
  const canEdit = has(...PERMISSIONS.editBudget);
  const { period } = usePeriod();
  const qc = useQueryClient();
  const campaigns = useCampaigns();
  const [lineDialog, setLineDialog] = useState<Partial<BudgetLine> | null>(null);
  const [expenseDialog, setExpenseDialog] = useState<Partial<Expense> | null>(null);
  const [confirm, setConfirm] = useState<{
    kind: "line" | "expense";
    id: string;
    label: string;
  } | null>(null);

  const lines = useQuery({
    queryKey: ["growth", "budget-lines"],
    queryFn: async () => {
      const { data, error } = await db.from("budget_lines").select("*").order("name");
      if (error) throw error;
      return (data as BudgetLine[]).map((l) => ({
        ...l,
        planned_amount: Number(l.planned_amount),
      }));
    },
  });
  const allExpenses = useQuery({
    queryKey: ["growth", "expenses"],
    queryFn: async () => {
      const { data, error } = await db
        .from("expenses")
        .select("*")
        .order("spent_on", { ascending: false });
      if (error) throw error;
      return (data as Expense[]).map((e) => ({ ...e, amount: Number(e.amount) }));
    },
  });
  const kpis = useQuery({
    queryKey: ["growth", "kpis", period.from, period.to],
    queryFn: () => fetchKpis(db, period.from, period.to),
  });

  const campaignName = useMemo(
    () => new Map((campaigns.data ?? []).map((c) => [c.id, c.name])),
    [campaigns.data],
  );
  const lineName = useMemo(
    () => new Map((lines.data ?? []).map((l) => [l.id, l.name])),
    [lines.data],
  );
  const inPeriod = (allExpenses.data ?? []).filter(
    (e) => e.spent_on >= period.from && e.spent_on <= period.to,
  );
  const spentByLine = new Map<string, number>();
  for (const e of allExpenses.data ?? [])
    spentByLine.set(e.budget_line_id, (spentByLine.get(e.budget_line_id) ?? 0) + e.amount);
  const planned = (lines.data ?? []).reduce((s, l) => s + l.planned_amount, 0);
  const spentAll = (allExpenses.data ?? []).reduce((s, e) => s + e.amount, 0);
  const spentPeriod = inPeriod.reduce((s, e) => s + e.amount, 0);

  const remove = useMutation({
    mutationFn: async (c: NonNullable<typeof confirm>) => {
      const { error } = await db
        .from(c.kind === "line" ? "budget_lines" : "expenses")
        .delete()
        .eq("id", c.id);
      if (error) {
        if (error.code === "23503")
          throw new Error("This budget line still has expenses. Move or delete them first.");
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["growth"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="Budget"
        description="Planned budget lines and recorded expenses in INR. Expenses feed cost per registration and cost per attendee everywhere."
        actions={<PeriodPicker />}
      />
      {!canEdit ? (
        <Note className="mb-4">
          Your role can view the budget. Admin and finance roles can change it.
        </Note>
      ) : null}
      {lines.error || allExpenses.error ? (
        <ErrorNote error={lines.error ?? allExpenses.error} />
      ) : null}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Planned budget"
          value={inr(planned)}
          sub={`${lines.data?.length ?? 0} budget lines`}
          source="Budget lines"
        />
        <Stat
          label="Recorded expenses (all time)"
          value={inr(spentAll)}
          sub={`${pct(ratio(spentAll, planned), 0)} of plan · ${inr(planned - spentAll)} left`}
          source="Finance ledger"
        />
        <Stat
          label="Recorded expenses (period)"
          value={inr(spentPeriod)}
          sub={`${shortDate(period.from)} – ${shortDate(period.to)}`}
          source="Finance ledger"
        />
        <Stat
          label="Platform-reported ad spend"
          value={
            kpis.data?.ad_spend_reported == null ? "Not reported" : inr(kpis.data.ad_spend_reported)
          }
          sub="From ad platforms, for comparison only. Not an expense."
          source="Platform-reported"
        />
      </div>

      <div className="grid gap-6">
        <Panel
          title="Budget lines"
          description="Planned amounts compared with all recorded expenses against each line."
          actions={
            canEdit ? (
              <Button size="sm" onClick={() => setLineDialog({ category: "marketing" })}>
                <Plus className="mr-1 h-4 w-4" /> New line
              </Button>
            ) : null
          }
        >
          {lines.isLoading ? (
            <Loading />
          ) : !lines.data?.length ? (
            <Empty>No budget lines yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[760px] text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Line</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Campaign</TableHead>
                    <TableHead className="text-right">Planned</TableHead>
                    <TableHead className="text-right">Recorded</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.data.map((l) => {
                    const spent = spentByLine.get(l.id) ?? 0;
                    return (
                      <TableRow key={l.id}>
                        <TableCell>
                          <div className="font-medium">{l.name}</div>
                          {l.notes ? (
                            <div className="max-w-[360px] text-xs text-muted-foreground">
                              {l.notes}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="capitalize">{l.category}</TableCell>
                        <TableCell className="text-xs">
                          {l.campaign_id
                            ? (campaignName.get(l.campaign_id) ?? "—")
                            : "All / not tagged"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {inr(l.planned_amount)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {inr(spent)}
                          <div className="text-xs text-muted-foreground">
                            {pct(ratio(spent, l.planned_amount), 0)}
                          </div>
                        </TableCell>
                        <TableCell
                          className={`text-right tabular-nums ${spent > l.planned_amount ? "text-destructive" : ""}`}
                        >
                          {inr(l.planned_amount - spent)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          {canEdit ? (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit ${l.name}`}
                                onClick={() => setLineDialog(l)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete ${l.name}`}
                                onClick={() =>
                                  setConfirm({ kind: "line", id: l.id, label: l.name })
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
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

        <Panel
          title="Expenses in the period"
          description={`${inPeriod.length} recorded expenses between ${shortDate(period.from)} and ${shortDate(period.to)}. Negative amounts are credits or refunds.`}
          actions={
            canEdit ? (
              <Button
                size="sm"
                disabled={!lines.data?.length}
                onClick={() =>
                  setExpenseDialog(
                    lines.data?.[0]
                      ? { spent_on: todayIST(), budget_line_id: lines.data[0].id }
                      : { spent_on: todayIST() },
                  )
                }
              >
                <Plus className="mr-1 h-4 w-4" /> New expense
              </Button>
            ) : null
          }
        >
          {allExpenses.isLoading ? (
            <Loading />
          ) : !inPeriod.length ? (
            <Empty>No expenses in this period.</Empty>
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <Table className="min-w-[760px] text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Campaign</TableHead>
                    <TableHead>Vendor / platform</TableHead>
                    <TableHead>Budget line</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inPeriod.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap">{shortDate(e.spent_on)}</TableCell>
                      <TableCell className="text-xs">
                        {e.campaign_id ? (campaignName.get(e.campaign_id) ?? "—") : "Not tagged"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.vendor ?? "—"}
                        {e.description ? (
                          <div className="text-muted-foreground">{e.description}</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs">
                        {lineName.get(e.budget_line_id) ?? "—"}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${e.amount < 0 ? "text-good" : ""}`}
                      >
                        {inr(e.amount)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        {canEdit ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Edit expense"
                              onClick={() => setExpenseDialog(e)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Delete expense"
                              onClick={() =>
                                setConfirm({
                                  kind: "expense",
                                  id: e.id,
                                  label: `${inr(e.amount)} on ${shortDate(e.spent_on)}`,
                                })
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Panel>
      </div>

      {lineDialog ? (
        <LineDialog
          key={lineDialog.id ?? "new"}
          initial={lineDialog}
          onClose={() => setLineDialog(null)}
        />
      ) : null}
      {expenseDialog ? (
        <ExpenseDialog
          key={expenseDialog.id ?? "new"}
          initial={expenseDialog}
          lines={lines.data ?? []}
          onClose={() => setExpenseDialog(null)}
        />
      ) : null}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {confirm?.kind === "line" ? "budget line" : "expense"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              “{confirm?.label}” will be permanently deleted and every cost figure will update. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && remove.mutate(confirm)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LineDialog({ initial, onClose }: { initial: Partial<BudgetLine>; onClose: () => void }) {
  const qc = useQueryClient();
  const campaigns = useCampaigns();
  const [f, setF] = useState({
    name: initial.name ?? "",
    category: initial.category ?? "marketing",
    campaign_id: initial.campaign_id ?? "",
    planned_amount: initial.planned_amount != null ? String(initial.planned_amount) : "",
    notes: initial.notes ?? "",
  });
  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(f.planned_amount);
      if (!Number.isFinite(amount) || amount < 0)
        throw new Error("The planned amount must be 0 or more.");
      const row = {
        name: f.name.trim(),
        category: f.category,
        campaign_id: f.campaign_id || null,
        planned_amount: amount,
        notes: f.notes.trim() || null,
      };
      const res = initial.id
        ? await db.from("budget_lines").update(row).eq("id", initial.id)
        : await db.from("budget_lines").insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      toast.success("Budget line saved");
      qc.invalidateQueries({ queryKey: ["growth"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial.id ? "Edit budget line" : "New budget line"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="sm:col-span-2">
            <Field label="Name">
              <Input
                required
                maxLength={120}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Category">
            <NativeSelect
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value as BudgetLine["category"] })}
            >
              {BUDGET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Planned amount (₹)">
            <Input
              type="number"
              required
              min={0}
              step="1"
              value={f.planned_amount}
              onChange={(e) => setF({ ...f, planned_amount: e.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Campaign (optional)">
              <NativeSelect
                value={f.campaign_id}
                onChange={(e) => setF({ ...f, campaign_id: e.target.value })}
              >
                <option value="">All / not tagged</option>
                {(campaigns.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Notes">
              <Input
                maxLength={500}
                value={f.notes}
                onChange={(e) => setF({ ...f, notes: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ExpenseDialog({
  initial,
  lines,
  onClose,
}: {
  initial: Partial<Expense>;
  lines: BudgetLine[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const campaigns = useCampaigns();
  const [f, setF] = useState({
    budget_line_id: initial.budget_line_id ?? lines[0]?.id ?? "",
    campaign_id: initial.campaign_id ?? "",
    amount: initial.amount != null ? String(initial.amount) : "",
    spent_on: initial.spent_on ?? todayIST(),
    vendor: initial.vendor ?? "",
    description: initial.description ?? "",
  });
  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(f.amount);
      if (!Number.isFinite(amount) || amount === 0)
        throw new Error("Enter a non-zero amount (negative for a credit or refund).");
      if (!/^-?\d+(\.\d{1,2})?$/.test(f.amount.trim()))
        throw new Error("Use at most two decimal places.");
      const row = {
        budget_line_id: f.budget_line_id,
        campaign_id: f.campaign_id || null,
        amount,
        spent_on: f.spent_on,
        vendor: f.vendor.trim() || null,
        description: f.description.trim() || null,
      };
      const res = initial.id
        ? await db.from("expenses").update(row).eq("id", initial.id)
        : await db.from("expenses").insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      toast.success("Expense saved");
      qc.invalidateQueries({ queryKey: ["growth"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial.id ? "Edit expense" : "New expense"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Amount (₹)" hint="Negative for a credit or refund.">
            <Input
              type="number"
              required
              step="0.01"
              value={f.amount}
              onChange={(e) => setF({ ...f, amount: e.target.value })}
            />
          </Field>
          <Field label="Date">
            <Input
              type="date"
              required
              value={f.spent_on}
              onChange={(e) => setF({ ...f, spent_on: e.target.value })}
            />
          </Field>
          <Field label="Budget line">
            <NativeSelect
              required
              value={f.budget_line_id}
              onChange={(e) => setF({ ...f, budget_line_id: e.target.value })}
            >
              {lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Campaign">
            <NativeSelect
              value={f.campaign_id}
              onChange={(e) => setF({ ...f, campaign_id: e.target.value })}
            >
              <option value="">Not tagged</option>
              {(campaigns.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Vendor / platform">
            <Input
              maxLength={120}
              value={f.vendor}
              onChange={(e) => setF({ ...f, vendor: e.target.value })}
            />
          </Field>
          <Field label="Description">
            <Input
              maxLength={500}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
