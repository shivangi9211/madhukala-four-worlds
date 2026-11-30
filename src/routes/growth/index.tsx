import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import {
  db,
  fetchCampaignRollup,
  fetchDailyFunnel,
  fetchKpis,
  fetchTargetProgress,
} from "@/lib/growth/db";
import { addDays, inr, num, pct, shortDate, todayIST } from "@/lib/growth/format";
import {
  analyseCampaigns,
  DECISION_RULES_TEXT,
  funnels,
  latestTargets,
  METRIC_LABELS,
  projectOutcome,
  ratio,
  type FunnelStage,
} from "@/lib/growth/metrics";
import { PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import type { Task, TargetProgress } from "@/lib/growth/types";
import { PeriodPicker, usePeriod } from "@/components/growth/period";
import {
  Empty,
  ErrorNote,
  Field,
  Loading,
  Note,
  PageHeader,
  Panel,
  Stat,
  VerdictBadge,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/growth/")({
  head: () => ({ meta: [{ title: "Dashboard — Growth Command Center" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { period } = usePeriod();
  const { from, to } = period;
  const kpis = useQuery({
    queryKey: ["growth", "kpis", from, to],
    queryFn: () => fetchKpis(db, from, to),
  });
  const rollup = useQuery({
    queryKey: ["growth", "rollup", from, to],
    queryFn: () => fetchCampaignRollup(db, from, to),
  });
  const targets = useQuery({
    queryKey: ["growth", "targets", from, to],
    queryFn: () => fetchTargetProgress(db, from, to),
  });
  const daily = useQuery({
    queryKey: ["growth", "daily", from, to],
    queryFn: () => fetchDailyFunnel(db, from, to),
  });
  const tasks = useQuery({
    queryKey: ["growth", "tasks", "open"],
    queryFn: async () => {
      const { data, error } = await db
        .from("tasks")
        .select("id, status, due_date, priority")
        .neq("status", "done");
      if (error) throw error;
      return data as Pick<Task, "id" | "status" | "due_date" | "priority">[];
    },
  });

  const error = kpis.error ?? rollup.error ?? targets.error ?? daily.error;
  const k = kpis.data;
  const campaigns = useMemo(
    () => (rollup.data ? analyseCampaigns(rollup.data) : []),
    [rollup.data],
  );
  const latest = useMemo(() => (targets.data ? latestTargets(targets.data) : []), [targets.data]);
  const target = (m: string) => latest.find((t) => t.metric === m);
  const projection = useMemo(() => {
    if (!k || !daily.data) return null;
    const pick = (m: string) => latest.find((t) => t.metric === m)?.current.period_end;
    const end = pick("verified_attendees") ?? pick("unique_registrations") ?? null;
    return projectOutcome(k, daily.data, end, todayIST());
  }, [k, daily.data, latest]);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Attendee growth from ${shortDate(from)} to ${shortDate(to)}. Every figure below is read live from the database.`}
        actions={<PeriodPicker />}
      />
      <Note className="mb-6">
        Loaded data: the <strong>synthetic CampusFest 2025 dataset</strong> supplied with the
        assignment (not Madhukala history), plus any changes made here. Platform-reported campaign
        metrics, first-party festival outcomes and recorded expenses are kept separate and never
        added together.
      </Note>
      {error ? <ErrorNote error={error} /> : null}
      {!k ? (
        <Loading />
      ) : (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat
              label="Verified attendees"
              value={num(k.verified_attendees)}
              sub={
                target("verified_attendees")
                  ? `${pct(target("verified_attendees")!.attainment, 0)} of ${num(target("verified_attendees")!.current.target_value)} target`
                  : "No target set"
              }
              source="First-party check-ins"
            />
            <Stat
              label="Unique registrations"
              value={num(k.unique_registrations)}
              sub={
                target("unique_registrations")
                  ? `${pct(target("unique_registrations")!.attainment, 0)} of ${num(target("unique_registrations")!.current.target_value)} target`
                  : "No target set"
              }
              source="First-party"
            />
            <Stat
              label="Show-up rate"
              value={pct(ratio(k.verified_attendees, k.unique_registrations))}
              sub="Verified attendees ÷ unique registrations"
              source="First-party"
            />
            <Stat
              label="Recorded expenses"
              value={inr(k.expenses_actual)}
              sub={
                k.budget_planned
                  ? `${pct(ratio(k.expenses_actual, k.budget_planned), 0)} of ${inr(k.budget_planned)} planned budget`
                  : "No budget planned"
              }
              source="Finance ledger"
            />
            <Stat
              label="Cost per verified attendee"
              value={inr(ratio(k.expenses_actual, k.verified_attendees))}
              sub={`Cost per registration ${inr(ratio(k.expenses_actual, k.unique_registrations))}`}
              source="Expenses ÷ outcomes"
            />
            <Stat
              label="Identified people"
              value={num(k.identified_people)}
              sub="People first seen in the period"
              source="First-party"
            />
            <Stat
              label="Website visits"
              value={num(k.website_visits)}
              sub={
                k.website_visits
                  ? "Page loads of the festival site"
                  : "No tracked visits in this period"
              }
              source="Site tracking"
            />
            <Stat
              label="Campaign reach"
              value={num(k.campaign_reach_reported)}
              sub={
                k.ad_spend_reported != null
                  ? `Platform-reported spend ${inr(k.ad_spend_reported)} (not an expense)`
                  : `${num(k.campaign_clicks)} clicks`
              }
              source="Platform-reported"
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <FunnelPanel
              title="Festival funnel"
              description="First-party outcomes: unique people, deduplicated."
              stages={funnels(k).festival}
              weakest={funnels(k).festivalBottleneck}
            />
            <FunnelPanel
              title="Campaign funnel"
              description="Platform-reported activity across all campaigns. Not comparable one-to-one with first-party counts."
              stages={funnels(k).campaign}
              weakest={funnels(k).campaignBottleneck}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
            <TargetsPanel latest={latest} loading={targets.isLoading} />
            <Panel
              title="Projected outcome"
              description="Where the target period is heading at the current pace."
            >
              {!projection ? (
                <Loading />
              ) : (
                <div className="grid gap-3 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <Stat
                      label="Projected registrations"
                      value={num(projection.projectedRegistrations)}
                    />
                    <Stat
                      label="Projected verified attendees"
                      value={num(projection.projectedAttendees)}
                    />
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd>
                      {projection.status === "final"
                        ? "Period ended: final actuals"
                        : projection.status === "projected"
                          ? `${projection.daysRemaining} days left`
                          : "Not started"}
                    </dd>
                    <dt className="text-muted-foreground">Target period ends</dt>
                    <dd>{shortDate(projection.targetEnd)}</dd>
                    <dt className="text-muted-foreground">Last day with outcomes</dt>
                    <dd>{shortDate(projection.lastDataDay)}</dd>
                    {projection.registrationRunRatePerDay != null ? (
                      <>
                        <dt className="text-muted-foreground">Run rate (last 14 days)</dt>
                        <dd>
                          {projection.registrationRunRatePerDay.toFixed(1)} registrations / day
                        </dd>
                      </>
                    ) : null}
                    <dt className="text-muted-foreground">Observed show-up</dt>
                    <dd>{pct(projection.observedShowUp)}</dd>
                  </dl>
                  <p className="text-xs text-muted-foreground">{projection.note}</p>
                </div>
              )}
            </Panel>
          </div>

          <CampaignTable campaigns={campaigns} loading={rollup.isLoading} />

          <TrendPanel daily={daily.data ?? []} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Budget"
              description="Recorded expenses vs planned budget (INR). Platform-reported spend is shown separately."
            >
              <div className="grid gap-3 text-sm">
                <BudgetBar planned={k.budget_planned} spent={k.expenses_actual} />
                <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Planned budget</dt>
                  <dd className="tabular-nums">{inr(k.budget_planned)}</dd>
                  <dt className="text-muted-foreground">Recorded expenses (this period)</dt>
                  <dd className="tabular-nums">{inr(k.expenses_actual)}</dd>
                  <dt className="text-muted-foreground">Remaining</dt>
                  <dd className="tabular-nums">{inr(k.budget_planned - k.expenses_actual)}</dd>
                  <dt className="text-muted-foreground">Platform-reported ad spend</dt>
                  <dd className="tabular-nums">
                    {k.ad_spend_reported == null ? "Not reported" : inr(k.ad_spend_reported)}
                  </dd>
                </dl>
                <Link to="/growth/budget" className="text-xs text-primary hover:underline">
                  Open budget →
                </Link>
              </div>
            </Panel>
            <Panel title="Execution" description="Open work in the task tracker.">
              {tasks.data ? (
                <div className="grid gap-3 text-sm">
                  <div className="grid grid-cols-3 gap-3">
                    <Stat label="Open tasks" value={num(tasks.data.length)} />
                    <Stat
                      label="Overdue"
                      value={num(
                        tasks.data.filter((t) => t.due_date && t.due_date < todayIST()).length,
                      )}
                    />
                    <Stat
                      label="Blocked"
                      value={num(tasks.data.filter((t) => t.status === "blocked").length)}
                    />
                  </div>
                  <Link to="/growth/tasks" className="text-xs text-primary hover:underline">
                    Open tasks →
                  </Link>
                </div>
              ) : (
                <Loading />
              )}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

function FunnelPanel({
  title,
  description,
  stages,
  weakest,
}: {
  title: string;
  description: string;
  stages: FunnelStage[];
  weakest: FunnelStage | null;
}) {
  const max = Math.max(1, ...stages.map((s) => s.value));
  return (
    <Panel title={title} description={description}>
      {stages.every((s) => !s.value) ? (
        <Empty>No data in this period.</Empty>
      ) : (
        <div className="grid gap-3">
          {stages.map((s) => (
            <div key={s.label}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span>{s.label}</span>
                <span className="tabular-nums font-medium">{num(s.value)}</span>
              </div>
              <div className="h-2.5 rounded bg-secondary">
                <div
                  className="h-2.5 rounded bg-primary/80"
                  style={{ width: `${Math.max(1, (s.value / max) * 100)}%` }}
                />
              </div>
              {s.rateFromPrevious != null ? (
                <div
                  className={`mt-1 text-xs ${weakest?.label === s.label ? "font-medium text-destructive" : "text-muted-foreground"}`}
                >
                  {pct(s.rateFromPrevious)} from previous stage
                  {weakest?.label === s.label ? " · biggest drop-off" : ""}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function TargetsPanel({
  latest,
  loading,
}: {
  latest: ReturnType<typeof latestTargets>;
  loading: boolean;
}) {
  const { has } = useGrowthAuth();
  const [editing, setEditing] = useState<TargetProgress | null>(null);
  const order = [
    "verified_attendees",
    "unique_registrations",
    "identified_people",
    "spend",
    "website_visits",
    "campaign_reach",
    "campaign_clicks",
  ];
  const rows = [...latest].sort((a, b) => order.indexOf(a.metric) - order.indexOf(b.metric));
  return (
    <Panel
      title="Targets vs actuals"
      description="Latest target version for each metric; earlier versions listed below each bar."
    >
      {loading ? (
        <Loading />
      ) : !rows.length ? (
        <Empty>No targets set.</Empty>
      ) : (
        <div className="grid gap-4">
          {rows.map((t) => {
            const isSpend = t.metric === "spend";
            const fmt = isSpend ? inr : num;
            const a = t.attainment ?? 0;
            return (
              <div key={t.metric}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{METRIC_LABELS[t.metric] ?? t.metric}</span>
                  <span className="flex items-center gap-2 tabular-nums">
                    {fmt(t.current.actual_value)} / {fmt(t.current.target_value)}{" "}
                    <span className="text-muted-foreground">({pct(t.attainment, 0)})</span>
                    {has(...PERMISSIONS.editTargets) ? (
                      <button
                        type="button"
                        aria-label={`Edit ${METRIC_LABELS[t.metric]} target`}
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => setEditing(t.current)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </span>
                </div>
                <div className="h-2.5 rounded bg-secondary">
                  <div
                    className={`h-2.5 rounded ${isSpend ? (a > 1 ? "bg-destructive" : "bg-chart-2") : a >= 1 ? "bg-good" : "bg-primary/80"}`}
                    style={{ width: `${Math.min(100, Math.max(1, a * 100))}%` }}
                  />
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {t.current.label ?? "Target"}
                  {t.current.effective_from ? ` (from ${shortDate(t.current.effective_from)})` : ""}
                  , period {shortDate(t.current.period_start)}–{shortDate(t.current.period_end)}
                  {t.earlier.length
                    ? ` · earlier: ${t.earlier.map((e) => `${e.label ?? "version"} ${fmt(e.target_value)}`).join(", ")}`
                    : ""}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {editing ? (
        <EditTargetDialog
          key={editing.target_id}
          target={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Panel>
  );
}

function EditTargetDialog({ target, onClose }: { target: TargetProgress; onClose: () => void }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(String(target.target_value));
  const save = useMutation({
    mutationFn: async () => {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) throw new Error("Enter a non-negative number.");
      const { error } = await db
        .from("targets")
        .update({ target_value: n })
        .eq("id", target.target_id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Target updated");
      qc.invalidateQueries({ queryKey: ["growth"] });
      onClose();
    },
    onError: (e) => toast.error(String((e as Error).message)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit target: {METRIC_LABELS[target.metric]}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field
            label={`Target value (${target.label ?? "current version"})`}
            hint="Changes apply to this target version immediately."
          >
            <Input
              type="number"
              min={0}
              step="1"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
          <DialogFooter>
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

function CampaignTable({
  campaigns,
  loading,
}: {
  campaigns: ReturnType<typeof analyseCampaigns>;
  loading: boolean;
}) {
  const [showRules, setShowRules] = useState(false);
  const sorted = [...campaigns].sort(
    (a, b) =>
      b.attributed_attendees - a.attributed_attendees || b.expenses_actual - a.expenses_actual,
  );
  return (
    <Panel
      title="Campaign performance"
      description="Attributed first-party outcomes and recorded expenses per campaign, with the weakest funnel stage compared with all campaigns."
      actions={
        <Button
          variant="ghost"
          size="sm"
          className="text-xs"
          onClick={() => setShowRules(!showRules)}
        >
          {showRules ? "Hide" : "Show"} decision rules
        </Button>
      }
    >
      {showRules ? (
        <ul className="mb-4 grid gap-1 rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
          {DECISION_RULES_TEXT.map((r) => (
            <li key={r}>• {r}</li>
          ))}
        </ul>
      ) : null}
      {loading ? (
        <Loading />
      ) : !sorted.length ? (
        <Empty>No campaigns yet.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[980px] text-xs">
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Decision</TableHead>
                <TableHead className="text-right">Registrations</TableHead>
                <TableHead className="text-right">Verified attendees</TableHead>
                <TableHead className="text-right">Show-up</TableHead>
                <TableHead className="text-right">Expenses</TableHead>
                <TableHead className="text-right">Cost / registration</TableHead>
                <TableHead className="text-right">Cost / attendee</TableHead>
                <TableHead className="text-right">CTR (platform)</TableHead>
                <TableHead>Weakest stage vs all campaigns</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((c) => (
                <TableRow key={c.campaign_id}>
                  <TableCell>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-muted-foreground">
                      {c.channel.replace(/_/g, " ")} · {c.status}
                      {c.owner_name ? ` · ${c.owner_name}` : ""}
                    </div>
                  </TableCell>
                  <TableCell>
                    <VerdictBadge verdict={c.verdict} title={c.verdictReason} />
                    <div className="mt-1 max-w-[200px] text-muted-foreground">
                      {c.verdictReason}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {num(c.attributed_registrations)}
                    <div className="text-muted-foreground">
                      {pct(c.shareOfRegistrations, 0)} of total
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {num(c.attributed_attendees)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{pct(c.showUp)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {inr(c.expenses_actual)}
                    <div className="text-muted-foreground">{pct(c.shareOfSpend, 0)} of spend</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {inr(c.costPerRegistration)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {inr(c.costPerAttendee)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{pct(c.ctr, 2)}</TableCell>
                  <TableCell>
                    {c.bottleneck ? (
                      <>
                        {c.bottleneck.stage}
                        <div className="text-muted-foreground">
                          {pct(c.bottleneck.rate)} vs {pct(c.bottleneck.portfolioRate)} overall
                        </div>
                      </>
                    ) : (
                      <span className="text-muted-foreground">No stage clearly below average</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Panel>
  );
}

function TrendPanel({
  daily,
}: {
  daily: {
    day: string;
    unique_registrations: number;
    verified_attendees: number;
    identified_people: number;
    expenses_actual: number;
  }[];
}) {
  const weekly = useMemo(() => {
    const m = new Map<
      string,
      {
        week: string;
        registrations: number;
        attendees: number;
        identified: number;
        expenses: number;
      }
    >();
    for (const d of daily) {
      const dt = new Date(`${d.day}T00:00:00Z`);
      const wk = addDays(d.day, -((dt.getUTCDay() + 6) % 7));
      const b = m.get(wk) ?? {
        week: wk,
        registrations: 0,
        attendees: 0,
        identified: 0,
        expenses: 0,
      };
      b.registrations += d.unique_registrations;
      b.attendees += d.verified_attendees;
      b.identified += d.identified_people;
      b.expenses += d.expenses_actual;
      m.set(wk, b);
    }
    return [...m.values()];
  }, [daily]);
  const hasData = weekly.some((w) => w.registrations || w.attendees || w.expenses || w.identified);
  return (
    <Panel
      title="Weekly trend"
      description="New identified people, unique registrations and verified attendees per week (bars), with recorded expenses (line, right axis)."
    >
      {!hasData ? (
        <Empty>No activity in this period.</Empty>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer>
            <ComposedChart data={weekly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="week"
                tickFormatter={(v: string) => shortDate(v).replace(/ \d{4}$/, "")}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              />
              <YAxis
                yAxisId="n"
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                width={44}
              />
              <YAxis
                yAxisId="r"
                orientation="right"
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                width={48}
              />
              <Tooltip
                formatter={(v: number, name: string) =>
                  name === "Recorded expenses" ? inr(v) : num(v)
                }
                labelFormatter={(v: string) => `Week of ${shortDate(v)}`}
                contentStyle={{
                  fontSize: 12,
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--card)",
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                yAxisId="n"
                dataKey="identified"
                name="Identified people"
                fill="var(--chart-2)"
                radius={[2, 2, 0, 0]}
              />
              <Bar
                yAxisId="n"
                dataKey="registrations"
                name="Unique registrations"
                fill="var(--chart-1)"
                radius={[2, 2, 0, 0]}
              />
              <Bar
                yAxisId="n"
                dataKey="attendees"
                name="Verified attendees"
                fill="var(--chart-3)"
                radius={[2, 2, 0, 0]}
              />
              <Line
                yAxisId="r"
                dataKey="expenses"
                name="Recorded expenses"
                stroke="var(--chart-4)"
                strokeWidth={2}
                dot={false}
                type="monotone"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

function BudgetBar({ planned, spent }: { planned: number; spent: number }) {
  const r = planned ? spent / planned : 0;
  return (
    <div>
      <div className="h-3 rounded bg-secondary">
        <div
          className={`h-3 rounded ${r > 1 ? "bg-destructive" : "bg-chart-2"}`}
          style={{ width: `${Math.min(100, Math.max(planned ? 1 : 0, r * 100))}%` }}
        />
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {planned ? `${pct(r, 0)} of the planned budget recorded as spent` : "No budget planned yet"}
      </div>
    </div>
  );
}
