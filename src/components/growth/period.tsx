import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { db, fetchCampaignDataRange, fetchDataExtent } from "@/lib/growth/db";
import { addDays, todayIST } from "@/lib/growth/format";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export interface Period {
  from: string;
  to: string;
}

interface PeriodCtx {
  period: Period;
  setPeriod: (p: Period) => void;
  extent: { first_day: string | null; last_day: string | null } | undefined;
  campaignRange: { first_day: string | null; last_day: string | null } | undefined;
}

const Ctx = createContext<PeriodCtx | null>(null);
const STORAGE_KEY = "growth.period";

function readStored(): Period | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (
      v &&
      /^\d{4}-\d{2}-\d{2}$/.test(v.from) &&
      /^\d{4}-\d{2}-\d{2}$/.test(v.to) &&
      v.from <= v.to
    )
      return v;
  } catch {
    /* storage unavailable */
  }
  return null;
}

/** The reporting period every page uses. Defaults to the range that has data. */
export function PeriodProvider({ children }: { children: ReactNode }) {
  const { data: extent } = useQuery({
    queryKey: ["growth", "extent"],
    queryFn: () => fetchDataExtent(db),
  });
  const { data: campaignRange } = useQuery({
    queryKey: ["growth", "campaign-range"],
    queryFn: () => fetchCampaignDataRange(db),
  });
  const [period, setPeriodState] = useState<Period | null>(() => readStored());

  useEffect(() => {
    // Default: the range with campaign data, outcomes or expenses; else the last 30 days.
    if (period || !campaignRange) return;
    const to = campaignRange.last_day ?? todayIST();
    setPeriodState({ from: campaignRange.first_day ?? addDays(to, -29), to });
  }, [campaignRange, period]);

  const setPeriod = (p: Period) => {
    setPeriodState(p);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch {
      /* storage unavailable */
    }
  };

  if (!period) return <div className="p-8 text-sm text-muted-foreground">Loading data range…</div>;
  return (
    <Ctx.Provider value={{ period, setPeriod, extent, campaignRange }}>{children}</Ctx.Provider>
  );
}

export function usePeriod(): PeriodCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePeriod must be used inside PeriodProvider");
  return v;
}

export function PeriodPicker() {
  const { period, setPeriod, extent, campaignRange } = usePeriod();
  const [draft, setDraft] = useState(period);
  useEffect(() => setDraft(period), [period]);
  const valid = draft.from && draft.to && draft.from <= draft.to;
  const presets: { label: string; p: Period }[] = [];
  const c = campaignRange;
  if (c?.first_day && c.last_day) {
    presets.push({ label: "Campaign data", p: { from: c.first_day, to: c.last_day } });
    presets.push({
      label: "Last 14 days of it",
      p: { from: addDays(c.last_day, -13), to: c.last_day },
    });
  }
  if (
    extent?.first_day &&
    extent.last_day &&
    (extent.first_day !== c?.first_day || extent.last_day !== c?.last_day)
  ) {
    presets.push({
      label: "All data incl. website visits",
      p: { from: extent.first_day, to: extent.last_day },
    });
  }
  const today = todayIST();
  presets.push({ label: "Last 30 days", p: { from: addDays(today, -29), to: today } });

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) setPeriod(draft);
      }}
    >
      <label className="grid gap-1 text-xs text-muted-foreground">
        From
        <Input
          type="date"
          className="h-8 w-[9.5rem]"
          value={draft.from}
          max={draft.to}
          onChange={(e) => setDraft({ ...draft, from: e.target.value })}
        />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        To
        <Input
          type="date"
          className="h-8 w-[9.5rem]"
          value={draft.to}
          min={draft.from}
          onChange={(e) => setDraft({ ...draft, to: e.target.value })}
        />
      </label>
      <Button
        type="submit"
        size="sm"
        variant="secondary"
        disabled={!valid || (draft.from === period.from && draft.to === period.to)}
      >
        Apply
      </Button>
      <div className="flex flex-wrap gap-1">
        {presets.map(({ label, p }) => (
          <Button
            key={label}
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-xs"
            onClick={() => setPeriod(p)}
          >
            {label}
          </Button>
        ))}
      </div>
    </form>
  );
}
