// Data access for the Growth Command Center. Every call runs as the signed-in
// user with the publishable key, so Row Level Security decides what can be read
// or written. No service-role key is used anywhere.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { CampaignRollup, DailyFunnel, Kpis, TargetProgress } from "./types";

// The generated types file has no tables (the schema comes from
// docs/growth-command-center/sql), so this client is untyped and the row
// shapes come from ./types.
export const db = supabase as unknown as SupabaseClient;

type Client = SupabaseClient;

function numeric<T extends object>(row: T): T {
  const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const [k, v] of Object.entries(out)) {
    if (
      typeof v === "string" &&
      /^-?\d+(\.\d+)?$/.test(v) &&
      !/(_id|^id|code|name|title|day|date|label)$/.test(k)
    )
      out[k] = Number(v);
  }
  return out as T;
}

async function rpc<T extends object>(
  client: Client,
  fn: string,
  args: Record<string, unknown>,
): Promise<T[]> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw error;
  return ((data ?? []) as T[]).map(numeric);
}

export async function fetchKpis(client: Client, from: string, to: string): Promise<Kpis> {
  const rows = await rpc<Kpis>(client, "growth_kpis", { _from: from, _to: to });
  if (!rows[0]) throw new Error("growth_kpis returned no row");
  return rows[0];
}

export const fetchCampaignRollup = (client: Client, from: string, to: string) =>
  rpc<CampaignRollup>(client, "growth_campaign_rollup", { _from: from, _to: to });

export const fetchDailyFunnel = (
  client: Client,
  from: string,
  to: string,
  campaignId?: string | null,
) =>
  rpc<DailyFunnel>(client, "growth_daily_funnel", {
    _from: from,
    _to: to,
    _campaign_id: campaignId ?? null,
  });

export const fetchTargetProgress = (client: Client, from: string, to: string) =>
  rpc<TargetProgress>(client, "growth_target_progress", { _from: from, _to: to });

export async function fetchDataExtent(
  client: Client,
): Promise<{ first_day: string | null; last_day: string | null }> {
  const rows = await rpc<{ first_day: string | null; last_day: string | null }>(
    client,
    "growth_data_extent",
    {},
  );
  return rows[0] ?? { first_day: null, last_day: null };
}

/** Throws the Supabase error so React Query shows it. */
export async function must<T>(
  promise: PromiseLike<{ data: T | null; error: unknown }>,
): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  return data as T;
}

/** First and last day with campaign activity, festival outcomes or expenses (website visits excluded). */
export async function fetchCampaignDataRange(
  client: Client,
): Promise<{ first_day: string | null; last_day: string | null }> {
  const edge = async (table: string, col: string, ascending: boolean) => {
    const { data, error } = await client.from(table).select(col).order(col, { ascending }).limit(1);
    if (error) throw error;
    return ((data?.[0] as unknown as Record<string, string> | undefined)?.[col] ?? null) as
      string | null;
  };
  const sources: [string, string][] = [
    ["outcome_counts", "count_date"],
    ["campaign_metrics", "metric_date"],
    ["expenses", "spent_on"],
  ];
  const firsts = (await Promise.all(sources.map(([t, c]) => edge(t, c, true)))).filter(
    (d): d is string => !!d,
  );
  const lasts = (await Promise.all(sources.map(([t, c]) => edge(t, c, false)))).filter(
    (d): d is string => !!d,
  );
  return { first_day: firsts.sort()[0] ?? null, last_day: lasts.sort().at(-1) ?? null };
}
