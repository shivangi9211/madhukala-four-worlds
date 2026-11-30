import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { db } from "@/lib/growth/db";
import { useCampaigns } from "@/lib/growth/queries";
import { errorMessage, num, shortDate, todayIST } from "@/lib/growth/format";
import { CSV_COLUMNS, CSV_TEMPLATE, validateCsv, type CsvResult } from "@/lib/growth/csv";
import { PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import {
  CHANNELS,
  type Campaign,
  type CampaignStatus,
  type OutcomeMetric,
} from "@/lib/growth/types";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

export const Route = createFileRoute("/growth/campaigns")({
  head: () => ({ meta: [{ title: "Campaigns — Growth Command Center" }] }),
  component: CampaignsPage,
});

function CampaignsPage() {
  const { has } = useGrowthAuth();
  const canEdit = has(...PERMISSIONS.editCampaigns);
  return (
    <div>
      <PageHeader
        title="Campaigns"
        description="Manage campaigns, record festival results and import daily platform metrics. Every change updates the dashboard and the AI analyst."
      />
      {!canEdit ? (
        <Note className="mb-4">
          Your role can view campaigns. Admin and marketing roles can make changes.
        </Note>
      ) : null}
      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">Campaigns</TabsTrigger>
          <TabsTrigger value="results">Record results</TabsTrigger>
          <TabsTrigger value="import">Import CSV</TabsTrigger>
        </TabsList>
        <TabsContent value="list" className="mt-4">
          <CampaignList canEdit={canEdit} canDelete={has(...PERMISSIONS.deleteCampaigns)} />
        </TabsContent>
        <TabsContent value="results" className="mt-4">
          <RecordResults canEdit={canEdit} />
        </TabsContent>
        <TabsContent value="import" className="mt-4">
          <CsvImport canEdit={canEdit} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const STATUSES: CampaignStatus[] = ["draft", "active", "paused", "completed"];

function CampaignList({ canEdit, canDelete }: { canEdit: boolean; canDelete: boolean }) {
  const campaigns = useCampaigns();
  const [editing, setEditing] = useState<Partial<Campaign> | null>(null);
  const [deleting, setDeleting] = useState<Campaign | null>(null);
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: async (c: Campaign) => {
      const { error } = await db.from("campaigns").delete().eq("id", c.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Campaign deleted");
      qc.invalidateQueries({ queryKey: ["growth"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Panel
      title="All campaigns"
      actions={
        canEdit ? (
          <Button size="sm" onClick={() => setEditing({ status: "draft", channel: "other" })}>
            <Plus className="mr-1 h-4 w-4" /> New campaign
          </Button>
        ) : null
      }
    >
      {campaigns.error ? <ErrorNote error={campaigns.error} /> : null}
      {campaigns.isLoading ? (
        <Loading />
      ) : !campaigns.data?.length ? (
        <Empty>No campaigns yet.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[900px] text-sm">
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Objective / audience</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <div className="font-medium">{c.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">{c.code}</div>
                  </TableCell>
                  <TableCell className="capitalize">{c.channel.replace(/_/g, " ")}</TableCell>
                  <TableCell className="capitalize">{c.status}</TableCell>
                  <TableCell>{c.owner_name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {shortDate(c.start_date)} – {shortDate(c.end_date)}
                  </TableCell>
                  <TableCell className="max-w-[320px] text-xs text-muted-foreground">
                    {c.objective ?? "—"}
                    {c.target_audience ? (
                      <div className="mt-1">Audience: {c.target_audience}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {canEdit ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${c.name}`}
                        onClick={() => setEditing(c)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${c.name}`}
                        onClick={() => setDeleting(c)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {editing ? (
        <CampaignDialog
          key={editing.id ?? "new"}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the campaign, its daily platform metrics, its attributed
              results and its campaign targets. Festival totals are not changed. Its expenses,
              budget lines and tasks stay but lose the link. This cannot be undone. To keep the
              history, set the status to “completed” instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove.mutate(deleting)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

function CampaignDialog({ initial, onClose }: { initial: Partial<Campaign>; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: initial.name ?? "",
    code: initial.code ?? "",
    channel: initial.channel ?? "other",
    status: initial.status ?? "draft",
    owner_name: initial.owner_name ?? "",
    start_date: initial.start_date ?? "",
    end_date: initial.end_date ?? "",
    objective: initial.objective ?? "",
    target_audience: initial.target_audience ?? "",
  });
  const set =
    (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setF({ ...f, [k]: e.target.value });
  const save = useMutation({
    mutationFn: async () => {
      const row = {
        name: f.name.trim(),
        code: f.code.trim().toLowerCase(),
        channel: f.channel,
        status: f.status,
        owner_name: f.owner_name.trim() || null,
        start_date: f.start_date || null,
        end_date: f.end_date || null,
        objective: f.objective.trim() || null,
        target_audience: f.target_audience.trim() || null,
      };
      if (row.start_date && row.end_date && row.end_date < row.start_date)
        throw new Error("The end date must be on or after the start date.");
      const res = initial.id
        ? await db.from("campaigns").update(row).eq("id", initial.id)
        : await db.from("campaigns").insert(row);
      if (res.error) {
        if (res.error.code === "23505")
          throw new Error(`The code "${row.code}" is already used by another campaign.`);
        throw res.error;
      }
    },
    onSuccess: () => {
      toast.success(initial.id ? "Campaign saved" : "Campaign created");
      qc.invalidateQueries({ queryKey: ["growth"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial.id ? "Edit campaign" : "New campaign"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Name">
            <Input required maxLength={120} value={f.name} onChange={set("name")} />
          </Field>
          <Field label="Code" hint="Lower case, used for CSV import and UTM campaign tags.">
            <Input
              required
              pattern="[a-z0-9][a-z0-9_\-]{1,59}"
              title="2–60 characters: a–z, 0–9, - or _"
              value={f.code}
              onChange={set("code")}
            />
          </Field>
          <Field label="Channel">
            <NativeSelect value={f.channel} onChange={set("channel")}>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, " ")}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Status">
            <NativeSelect value={f.status} onChange={set("status")}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Owner">
            <Input maxLength={80} value={f.owner_name} onChange={set("owner_name")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start">
              <Input type="date" value={f.start_date} onChange={set("start_date")} />
            </Field>
            <Field label="End">
              <Input
                type="date"
                value={f.end_date}
                min={f.start_date || undefined}
                onChange={set("end_date")}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Objective">
              <Textarea maxLength={500} rows={2} value={f.objective} onChange={set("objective")} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Target audience">
              <Input maxLength={300} value={f.target_audience} onChange={set("target_audience")} />
            </Field>
          </div>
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

const OUTCOMES: { value: OutcomeMetric; label: string }[] = [
  { value: "unique_registrations", label: "Unique registrations" },
  { value: "verified_attendees", label: "Verified attendees" },
  { value: "identified_people", label: "Identified people" },
];

interface OutcomeRow {
  id: string;
  metric: OutcomeMetric;
  count_date: string;
  value: number;
  campaign_id: string | null;
  source_note: string;
  created_at: string;
}

function RecordResults({ canEdit }: { canEdit: boolean }) {
  const campaigns = useCampaigns();
  const qc = useQueryClient();
  const [f, setF] = useState({
    metric: "unique_registrations" as OutcomeMetric,
    scope: "festival",
    date: todayIST(),
    value: "",
    note: "",
  });
  const recent = useQuery({
    queryKey: ["growth", "outcome-entries"],
    queryFn: async () => {
      const { data, error } = await db
        .from("outcome_counts")
        .select("id, metric, count_date, value, campaign_id, source_note, created_at")
        .not("created_by", "is", null)
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return data as OutcomeRow[];
    },
  });
  const names = useMemo(
    () => new Map((campaigns.data ?? []).map((c) => [c.id, c.name])),
    [campaigns.data],
  );
  const save = useMutation({
    mutationFn: async () => {
      const value = Number(f.value);
      if (!Number.isInteger(value) || value < 0)
        throw new Error("Enter a whole number of 0 or more.");
      const { error } = await db.from("outcome_counts").insert({
        metric: f.metric,
        count_date: f.date,
        value,
        campaign_id: f.scope === "festival" ? null : f.scope,
        source_note:
          f.note.trim() ||
          (f.scope === "festival"
            ? "Manual entry: festival total"
            : "Manual entry: campaign attribution"),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Result recorded");
      setF({ ...f, value: "", note: "" });
      qc.invalidateQueries({ queryKey: ["growth"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("outcome_counts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Entry removed");
      qc.invalidateQueries({ queryKey: ["growth"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
      <Panel title="Record new results" description="Add the new people counted on one day.">
        <Note className="mb-4">
          Festival totals and campaign attribution are separate records. A festival total counts
          everyone; a campaign entry records how many of those people came through that campaign.
          Recording one does not change the other, so record both when both are known.
        </Note>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Result">
            <NativeSelect
              value={f.metric}
              disabled={!canEdit}
              onChange={(e) => setF({ ...f, metric: e.target.value as OutcomeMetric })}
            >
              {OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Counts toward">
            <NativeSelect
              value={f.scope}
              disabled={!canEdit}
              onChange={(e) => setF({ ...f, scope: e.target.value })}
            >
              <option value="festival">Festival total (all sources)</option>
              {(campaigns.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  Attributed to: {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input
                type="date"
                required
                disabled={!canEdit}
                value={f.date}
                onChange={(e) => setF({ ...f, date: e.target.value })}
              />
            </Field>
            <Field label="New count">
              <Input
                type="number"
                required
                min={0}
                step={1}
                disabled={!canEdit}
                value={f.value}
                onChange={(e) => setF({ ...f, value: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Source note (optional)">
            <Input
              maxLength={200}
              disabled={!canEdit}
              placeholder="e.g. Registration form export"
              value={f.note}
              onChange={(e) => setF({ ...f, note: e.target.value })}
            />
          </Field>
          <Button type="submit" disabled={!canEdit || save.isPending}>
            Record
          </Button>
        </form>
      </Panel>
      <Panel
        title="Recent manual entries"
        description="Entries made in the app (the original dataset is not listed here)."
      >
        {recent.error ? <ErrorNote error={recent.error} /> : null}
        {recent.isLoading ? (
          <Loading />
        ) : !recent.data?.length ? (
          <Empty>No manual entries yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Counts toward</TableHead>
                  <TableHead className="text-right">Count</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.data.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{shortDate(r.count_date)}</TableCell>
                    <TableCell>{OUTCOMES.find((o) => o.value === r.metric)?.label}</TableCell>
                    <TableCell className="text-xs">
                      {r.campaign_id ? (names.get(r.campaign_id) ?? "Campaign") : "Festival total"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{num(r.value)}</TableCell>
                    <TableCell className="text-right">
                      {canEdit ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove entry"
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(r.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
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
  );
}

function CsvImport({ canEdit }: { canEdit: boolean }) {
  const campaigns = useCampaigns();
  const qc = useQueryClient();
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<CsvResult | null>(null);
  const [checking, setChecking] = useState(false);
  const batches = useQuery({
    queryKey: ["growth", "import-batches"],
    queryFn: async () => {
      const { data, error } = await db
        .from("import_batches")
        .select("id, file_name, row_count, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data as {
        id: string;
        file_name: string | null;
        row_count: number;
        created_at: string;
      }[];
    },
  });

  async function onFile(file: File | undefined) {
    setResult(null);
    if (!file) return;
    setFileName(file.name);
    if (file.size > 2_000_000) {
      setResult({ rows: [], keys: [], errors: ["The file is larger than 2 MB."] });
      return;
    }
    setChecking(true);
    try {
      const text = await file.text();
      const byCode = new Map((campaigns.data ?? []).map((c) => [c.code, c.id]));
      const r = validateCsv(text, byCode);
      // Check the database for rows that already exist for the same campaign and date.
      if (r.keys.length) {
        const ids = [...new Set(r.keys.map((k) => k.campaign_id))];
        const dates = r.keys.map((k) => k.metric_date).sort();
        const { data, error } = await db
          .from("campaign_metrics")
          .select("campaign_id, metric_date")
          .in("campaign_id", ids)
          .gte("metric_date", dates[0])
          .lte("metric_date", dates[dates.length - 1]);
        if (error) throw error;
        const existing = new Set(
          (data ?? []).map(
            (d: { campaign_id: string; metric_date: string }) =>
              `${d.campaign_id}|${d.metric_date}`,
          ),
        );
        for (const k of r.keys)
          if (existing.has(`${k.campaign_id}|${k.metric_date}`))
            r.errors.push(`Line ${k.line}: ${k.code} already has metrics for ${k.metric_date}.`);
      }
      setResult(r);
    } catch (e) {
      setResult({ rows: [], keys: [], errors: [errorMessage(e)] });
    } finally {
      setChecking(false);
    }
  }

  const doImport = useMutation({
    mutationFn: async () => {
      const { error } = await db.rpc("import_campaign_metrics", {
        _file_name: fileName,
        _rows: result!.rows,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Imported ${result!.rows.length} rows`);
      setResult(null);
      setFileName("");
      qc.invalidateQueries({ queryKey: ["growth"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`;
  const ready = result && !result.errors.length && result.rows.length > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <Panel
        title="Import daily campaign metrics"
        description="Platform-reported numbers per campaign per day. A file is imported completely or not at all."
      >
        <div className="grid gap-4 text-sm">
          <div className="text-xs text-muted-foreground">
            Columns: <span className="font-mono">{CSV_COLUMNS.join(", ")}</span>.{" "}
            <span className="font-mono">campaign_code</span> and{" "}
            <span className="font-mono">metric_date</span> (YYYY-MM-DD) are required; empty metric
            cells stay empty. Platform spend is stored as platform-reported, never as an expense.
            Rows for a campaign and date that already exist are rejected.
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={template}
              download="campaign-metrics-template.csv"
              className="inline-flex items-center text-sm text-primary hover:underline"
            >
              <Download className="mr-1 h-4 w-4" /> Download template
            </a>
          </div>
          <label
            className={`flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed p-6 ${canEdit ? "hover:bg-secondary/50" : "cursor-not-allowed opacity-60"}`}
          >
            <Upload className="h-4 w-4" />
            <span>{fileName || "Choose a .csv file"}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={!canEdit}
              onChange={(e) => onFile(e.target.files?.[0])}
              onClick={(e) => ((e.target as HTMLInputElement).value = "")}
            />
          </label>
          {checking ? <Loading label="Checking the file…" /> : null}
          {result ? (
            result.errors.length ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
              >
                <p className="font-medium text-destructive">
                  Not imported: fix{" "}
                  {result.errors.length === 1
                    ? "this problem"
                    : `these ${result.errors.length} problems`}{" "}
                  and choose the file again.
                </p>
                <ul className="mt-2 grid gap-1 text-xs text-destructive">
                  {result.errors.map((e) => (
                    <li key={e}>• {e}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="grid gap-3">
                <p className="text-sm">
                  <strong>{result.rows.length}</strong> valid rows, no duplicates. Preview:
                </p>
                <div className="overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Campaign</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Impr.</TableHead>
                        <TableHead className="text-right">Reach</TableHead>
                        <TableHead className="text-right">Clicks</TableHead>
                        <TableHead className="text-right">Sessions</TableHead>
                        <TableHead className="text-right">Starts</TableHead>
                        <TableHead className="text-right">Platform spend</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.rows.slice(0, 8).map((r, i) => {
                        const k = result.keys[i];
                        return (
                          <TableRow key={`${r.campaign_id}|${r.metric_date}`}>
                            <TableCell className="font-mono">{k?.code}</TableCell>
                            <TableCell>{r.metric_date}</TableCell>
                            <TableCell className="text-right">{num(r.impressions)}</TableCell>
                            <TableCell className="text-right">{num(r.reach)}</TableCell>
                            <TableCell className="text-right">{num(r.clicks)}</TableCell>
                            <TableCell className="text-right">
                              {num(r.landing_page_sessions)}
                            </TableCell>
                            <TableCell className="text-right">
                              {num(r.registration_starts)}
                            </TableCell>
                            <TableCell className="text-right">{num(r.spend)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <Button
                  className="justify-self-start"
                  disabled={!ready || !canEdit || doImport.isPending}
                  onClick={() => doImport.mutate()}
                >
                  {doImport.isPending ? "Importing…" : `Import ${result.rows.length} rows`}
                </Button>
              </div>
            )
          ) : null}
        </div>
      </Panel>
      <Panel title="Recent imports">
        {batches.isLoading ? (
          <Loading />
        ) : !batches.data?.length ? (
          <Empty>No imports yet.</Empty>
        ) : (
          <ul className="grid gap-2 text-sm">
            {batches.data.map((b) => (
              <li key={b.id} className="rounded-md border p-2">
                <div className="truncate font-medium" title={b.file_name ?? ""}>
                  {b.file_name ?? "Unnamed file"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {num(b.row_count)} rows · {new Date(b.created_at).toLocaleString("en-IN")}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
