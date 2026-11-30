// CSV import of daily, platform-reported campaign metrics.
// Validation happens here (so the user sees every problem before importing)
// and again in the database: import_campaign_metrics() runs in one transaction
// and rejects the whole file if any campaign + date already exists.

export const CSV_COLUMNS = [
  "campaign_code",
  "metric_date",
  "impressions",
  "reach",
  "clicks",
  "landing_page_sessions",
  "registration_starts",
  "platform_conversions",
  "platform_spend_inr",
] as const;

const METRIC_COLUMNS = CSV_COLUMNS.slice(2);
export const CSV_MAX_ROWS = 5000;

export const CSV_TEMPLATE =
  CSV_COLUMNS.join(",") + "\ncampus-ambassadors,2025-04-21,12000,8000,240,180,60,40,1500\n";

export interface ImportRow {
  campaign_id: string;
  metric_date: string;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  landing_page_sessions: number | null;
  registration_starts: number | null;
  platform_conversions: number | null;
  spend: number | null;
}

export interface CsvResult {
  rows: ImportRow[];
  errors: string[];
  /** Line numbers paired with the campaign/date key, used for the duplicate check against the database. */
  keys: { line: number; campaign_id: string; code: string; metric_date: string }[];
}

/** RFC 4180 style parser: quoted fields, escaped quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.startsWith(String.fromCharCode(0xfeff)) ? text.slice(1) : text; // drop a byte-order mark
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    out.push(row);
  }
  return out.filter((r) => r.some((f) => f.trim() !== ""));
}

function validDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function validateCsv(text: string, campaignsByCode: Map<string, string>): CsvResult {
  const errors: string[] = [];
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], keys: [], errors: ["The file has no data rows."] };

  const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const missing = ["campaign_code", "metric_date"].filter((c) => !header.includes(c));
  if (missing.length) errors.push(`Missing required column(s): ${missing.join(", ")}.`);
  const unknown = header.filter((h) => h && !(CSV_COLUMNS as readonly string[]).includes(h));
  if (unknown.length)
    errors.push(`Unknown column(s): ${unknown.join(", ")}. Expected: ${CSV_COLUMNS.join(", ")}.`);
  const dupHeaders = header.filter((h, i) => header.indexOf(h) !== i);
  if (dupHeaders.length) errors.push(`Repeated column(s): ${[...new Set(dupHeaders)].join(", ")}.`);
  if (errors.length) return { rows: [], keys: [], errors };

  const data = table.slice(1);
  if (data.length > CSV_MAX_ROWS)
    return {
      rows: [],
      keys: [],
      errors: [`The file has ${data.length} rows; the limit is ${CSV_MAX_ROWS}.`],
    };

  const col = (name: string) => header.indexOf(name);
  const rows: ImportRow[] = [];
  const keys: CsvResult["keys"] = [];
  const seen = new Map<string, number>();

  data.forEach((cells, i) => {
    const line = i + 2;
    if (cells.length > header.length)
      errors.push(
        `Line ${line}: has ${cells.length} values but the header has ${header.length} columns.`,
      );
    const get = (name: string) => (col(name) >= 0 ? (cells[col(name)] ?? "").trim() : "");
    const code = get("campaign_code").toLowerCase();
    const date = get("metric_date");
    const campaignId = campaignsByCode.get(code);
    if (!code) errors.push(`Line ${line}: campaign_code is empty.`);
    else if (!campaignId) errors.push(`Line ${line}: no campaign has the code "${code}".`);
    if (!validDate(date))
      errors.push(`Line ${line}: metric_date "${date}" is not a valid YYYY-MM-DD date.`);

    const values: Record<string, number | null> = {};
    let anyMetric = false;
    for (const m of METRIC_COLUMNS) {
      const raw = get(m).replace(/,/g, "");
      if (raw === "") {
        values[m] = null;
        continue;
      }
      const isMoney = m === "platform_spend_inr";
      const ok = isMoney ? /^\d+(\.\d{1,2})?$/.test(raw) : /^\d+$/.test(raw);
      const n = Number(raw);
      if (!ok || !Number.isFinite(n))
        errors.push(
          `Line ${line}: ${m} "${get(m)}" must be a non-negative ${isMoney ? "amount" : "whole number"}.`,
        );
      else if (!isMoney && n > 2147483647) errors.push(`Line ${line}: ${m} is too large.`);
      else {
        values[m] = n;
        anyMetric = true;
      }
    }
    if (!anyMetric) errors.push(`Line ${line}: at least one metric value is required.`);

    if (code && validDate(date)) {
      const key = `${code}|${date}`;
      if (seen.has(key))
        errors.push(`Line ${line}: duplicates line ${seen.get(key)} (same campaign and date).`);
      else seen.set(key, line);
    }
    if (campaignId && validDate(date)) {
      keys.push({ line, campaign_id: campaignId, code, metric_date: date });
      rows.push({
        campaign_id: campaignId,
        metric_date: date,
        impressions: values["impressions"] ?? null,
        reach: values["reach"] ?? null,
        clicks: values["clicks"] ?? null,
        landing_page_sessions: values["landing_page_sessions"] ?? null,
        registration_starts: values["registration_starts"] ?? null,
        platform_conversions: values["platform_conversions"] ?? null,
        spend: values["platform_spend_inr"] ?? null,
      });
    }
  });

  if (errors.length > 50)
    return {
      rows,
      keys,
      errors: [...errors.slice(0, 50), `…and ${errors.length - 50} more problems.`],
    };
  return { rows, keys, errors };
}
