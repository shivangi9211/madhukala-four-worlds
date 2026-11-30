// AI Growth Analyst (server only). Gemini answers by calling read-only tools
// that query the live database as the signed-in user (Row Level Security
// applies), with calculations done in code. It can only *propose* tasks; the
// user confirms each one in the browser before anything is written.
// GEMINI_API_KEY is read from the server environment and never leaves it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculate } from "./calc";
import {
  fetchCampaignRollup,
  fetchDailyFunnel,
  fetchDataExtent,
  fetchKpis,
  fetchTargetProgress,
} from "./db";
import { addDays, todayIST } from "./format";
import {
  analyseCampaigns,
  DECISION_RULES_TEXT,
  funnels,
  latestTargets,
  METRIC_LABELS,
  projectOutcome,
  ratio,
} from "./metrics";
import type { BudgetLine, Campaign, Expense, Task, TaskProposal } from "./types";

export type { TaskProposal };

const DEFAULT_MODEL = "gemini-3.5-flash";
/** Server setting GEMINI_MODEL switches the model (for example when one model's daily quota is used up). */
const modelName = () => {
  const m = process.env["GEMINI_MODEL"]?.trim();
  return m && /^[a-z0-9.-]+$/.test(m) ? m : DEFAULT_MODEL;
};

// Time and step limits. The hosting platform kills a request at 300 s, so the
// analyst must always finish (with an answer or a clear error) well before it.
/** Whole answer, end to end. */
const ANALYST_DEADLINE_MS = 150_000;
/** One Gemini request, including reading the response body. */
const GEMINI_CALL_TIMEOUT_MS = 60_000;
/** When less than this is left, the next Gemini round must answer without tools. */
const FINAL_ANSWER_RESERVE_MS = 45_000;
/** Do not start a Gemini round with less time than this left. */
const MIN_ROUND_MS = 8_000;
/** One database tool call, and each setup query. */
const TOOL_TIMEOUT_MS = 15_000;
/** The audit insert is best effort and must not hold up the answer. */
const AUDIT_TIMEOUT_MS = 5_000;
/** Gemini rounds that may call tools; one more round then has to answer. */
const MAX_TOOL_ROUNDS = 4;
const MAX_CALLS_PER_ROUND = 6;
const MAX_TOOL_CALLS = 12;

const TIMEOUT_MESSAGE =
  "The analysis took too long and was stopped. Please try again, or ask a narrower question (for example one campaign or a shorter period).";

/** An error whose message is safe to show to the user, tagged with the stage that failed. */
class AnalystError extends Error {
  constructor(
    message: string,
    readonly stage: string,
  ) {
    super(message);
    this.name = "AnalystError";
  }
}

/** Rejects with an AnalystError if `work` has not settled within `ms`. */
function withTimeout<T>(
  work: PromiseLike<T>,
  ms: number,
  stage: string,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    Promise.resolve(work),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new AnalystError(message, stage)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

type LogValue = string | number | boolean | null | undefined;
/** Diagnostic log line: ids, stage names, counts and durations only (never keys, questions or data). */
function log(
  level: "info" | "warn" | "error",
  req: string,
  event: string,
  fields: Record<string, LogValue> = {},
) {
  const parts = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}`);
  console[level](`[analyst] req=${req} ${event}${parts.length ? ` ${parts.join(" ")}` : ""}`);
}

const errorText = (e: unknown) =>
  (e instanceof Error
    ? e.message
    : e && typeof e === "object" && "message" in e
      ? String((e as { message: unknown }).message)
      : String(e)
  ).slice(0, 200);

export interface AnalystInput {
  question: string;
  history: { role: "user" | "model"; text: string }[];
  period: { from: string; to: string };
}

export interface AnalystResult {
  answer: string;
  proposals: TaskProposal[];
  /** Each tool call with its arguments as JSON text. */
  toolCalls: { name: string; args: string }[];
  model: string;
}

const DATE = { type: "string", description: "Date as YYYY-MM-DD" };
const TOOLS = [
  {
    name: "get_overview",
    description:
      "Festival-level KPIs for a date range: platform-reported campaign funnel, first-party festival funnel (identified people, unique registrations, verified attendees), website visits, recorded expenses vs planned budget, targets vs actuals (all target versions), projected outcome, and the date range that has data.",
    parameters: { type: "object", properties: { from: DATE, to: DATE } },
  },
  {
    name: "get_campaign_performance",
    description:
      "Per-campaign KPIs for a date range: platform metrics, attributed registrations and verified attendees, recorded expenses, conversion rates at each stage, cost per registration, cost per verified attendee, show-up rate, budget use, share of registrations and spend, the weakest funnel stage vs the portfolio, and the scale/keep/change/stop verdict with its rule.",
    parameters: {
      type: "object",
      properties: {
        from: DATE,
        to: DATE,
        campaign_code: {
          type: "string",
          description: "Optional campaign code to return only one campaign",
        },
      },
    },
  },
  {
    name: "get_trend",
    description:
      "Daily or weekly time series of funnel metrics and recorded expenses, for the festival or one campaign. Use it to explain changes over time.",
    parameters: {
      type: "object",
      properties: {
        from: DATE,
        to: DATE,
        campaign_code: { type: "string", description: "Optional campaign code" },
        granularity: { type: "string", enum: ["day", "week"], description: "Default week" },
      },
    },
  },
  {
    name: "get_campaigns",
    description:
      "Campaign records: name, code, channel, status, objective, target audience, owner name, planned dates.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "get_budget",
    description:
      "Budget lines (planned INR) and recorded expenses (INR) by line and by campaign for a date range, plus platform-reported ad spend shown separately (it is not an expense).",
    parameters: { type: "object", properties: { from: DATE, to: DATE } },
  },
  {
    name: "get_tasks",
    description:
      "Tasks in the management tool with status, priority, due date, linked campaign and whether they are overdue.",
    parameters: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["todo", "in_progress", "blocked", "done", "open"],
          description: "open = anything not done",
        },
        campaign_code: { type: "string" },
      },
    },
  },
  {
    name: "calculate",
    description:
      "Evaluate an arithmetic expression exactly (+ - * / ^ and parentheses). Use it for every calculation not already returned by a tool.",
    parameters: {
      type: "object",
      properties: { expression: { type: "string" } },
      required: ["expression"],
    },
  },
  {
    name: "propose_task",
    description:
      "Propose ONE task for the management tool. It is NOT created: the user sees it and must confirm. Use only when the user asks for an action or task, or after a recommendation the user wants to act on.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short imperative title, max 120 characters" },
        description: {
          type: "string",
          description: "What to do and the success threshold, max 600 characters",
        },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        due_date: DATE,
        campaign_code: { type: "string" },
        rationale: { type: "string", description: "The data behind the task, with numbers" },
      },
      required: ["title", "description", "priority", "rationale"],
    },
  },
];

function systemPrompt(
  period: { from: string; to: string },
  extent: { first_day: string | null; last_day: string | null },
) {
  return `You are the AI Growth Analyst inside the MADHUKALA Growth Command Center (IIT Bombay cultural festival, Mumbai). Challenge: maximise verified attendees.

Today (India): ${todayIST()}. The dashboard period the user is looking at: ${period.from} to ${period.to}. Data exists from ${extent.first_day ?? "n/a"} to ${extent.last_day ?? "n/a"}. Use the dashboard period unless the user names another one, and say which period you used.

Rules:
1. Answer only from tool results. Call tools before answering any question about performance, budget, targets or tasks. Never invent or estimate a number that a tool did not return; use the calculate tool for any arithmetic not already in a tool result.
2. Keep metric families separate and name them precisely: platform-reported campaign metrics (impressions, reach, clicks, landing-page sessions, registration starts, platform conversions, platform-reported spend); first-party festival outcomes (identified people, unique registrations, verified attendees); recorded expenses (finance ledger) vs planned budget. Never add campaign-attributed outcomes to festival totals, never add platform-reported spend to recorded expenses, and never call reach "visits" or registrations "attendees".
3. The loaded data is the synthetic CampusFest 2025 dataset provided for the assignment, plus any changes the team made. It is not Madhukala history; say so if the user treats it as history.
4. Distinguish evidence (tool data) from assumptions or judgement, and label assumptions. Any accommodation figure such as 6,000 beds is an unverified planning assumption, not data.
5. If the data cannot answer the question, say so plainly and name what is missing. Not stored: individual people, demographics, colleges or cities of attendees, outstation share, registration status (confirmed/cancelled/waitlisted), ticket revenue, sponsorship, creative-level or hourly ad data, competitor or market data, survey or sentiment data. Do not fill gaps with general knowledge.
6. Scale/keep/change/stop verdicts follow these rules exactly:
${DECISION_RULES_TEXT.map((r) => `   - ${r}`).join("\n")}
7. To turn a recommendation into work, call propose_task (one call per task, at most 3). Tasks are only created after the user confirms them in the app, so never say a task was created; say it is proposed and awaiting confirmation.
8. Be concise: lead with the answer, then the key figures (with period and metric family), then the recommendation. Use INR with Indian digit grouping (₹2,74,000). Use short markdown (bold, bullet lists, small tables).`;
}

type Db = SupabaseClient;

/** Arguments Gemini may pass to the tools (all optional and untrusted). */
interface ToolArgs {
  from?: unknown;
  to?: unknown;
  campaign_code?: unknown;
  granularity?: unknown;
  status?: unknown;
  expression?: unknown;
  title?: unknown;
  description?: unknown;
  priority?: unknown;
  due_date?: unknown;
  rationale?: unknown;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * Runs one analyst answer. Always settles within ANALYST_DEADLINE_MS: with an
 * answer, or with an Error whose message is safe to show to the user.
 */
export async function runAnalyst(
  client: Db,
  userId: string,
  input: AnalystInput,
): Promise<AnalystResult> {
  const req = Math.random().toString(36).slice(2, 8);
  const started = Date.now();
  const state = { stage: "setup" };
  log("info", req, "start", { model: modelName(), history: input.history.length });
  try {
    const result = await analyse(client, userId, input, req, started, state);
    log("info", req, "done", {
      ms: Date.now() - started,
      tools: result.toolCalls.length,
      proposals: result.proposals.length,
    });
    return result;
  } catch (e) {
    log("error", req, "failed", {
      stage: state.stage,
      ms: Date.now() - started,
      error: JSON.stringify(errorText(e)),
    });
    if (e instanceof AnalystError) throw new Error(e.message);
    throw new Error(
      `The analyst failed while ${state.stage === "setup" ? "loading data" : state.stage}. Please try again.`,
    );
  }
}

async function analyse(
  client: Db,
  userId: string,
  input: AnalystInput,
  req: string,
  started: number,
  state: { stage: string },
): Promise<AnalystResult> {
  const deadline = started + ANALYST_DEADLINE_MS;
  const model = modelName();
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey)
    throw new AnalystError(
      "The AI analyst is not configured: GEMINI_API_KEY is missing on the server.",
      "setup",
    );

  const dbSlow = "The database did not respond in time. Please try again.";
  const setupStarted = Date.now();
  const [roleRes, extent, campaignRes] = await Promise.all([
    withTimeout(
      client.from("user_roles").select("role").eq("user_id", userId),
      TOOL_TIMEOUT_MS,
      "setup",
      dbSlow,
    ),
    withTimeout(fetchDataExtent(client), TOOL_TIMEOUT_MS, "setup", dbSlow),
    withTimeout(
      client
        .from("campaigns")
        .select(
          "id, name, code, channel, status, objective, target_audience, owner_name, start_date, end_date",
        )
        .order("name"),
      TOOL_TIMEOUT_MS,
      "setup",
      dbSlow,
    ),
  ]);
  if (roleRes.error)
    throw new AnalystError("Could not check your access. Please try again.", "setup");
  if (!roleRes.data?.length)
    throw new AnalystError(
      "Your account has no Growth Command Center role yet. Ask an admin to invite you.",
      "setup",
    );
  log("info", req, "setup_ok", { ms: Date.now() - setupStarted });
  const campaigns = (campaignRes.data ?? []) as Campaign[];
  const byCode = new Map(campaigns.map((c) => [c.code, c]));
  const byId = new Map(campaigns.map((c) => [c.id, c]));

  const range = (args: ToolArgs) => ({
    from: isDate(args.from) ? args.from : input.period.from,
    to: isDate(args.to) ? args.to : input.period.to,
  });
  const campaignFor = (code: unknown) => {
    if (code == null || code === "") return { campaign: null };
    const c = byCode.get(String(code).trim().toLowerCase());
    if (!c)
      return {
        error: `No campaign has the code "${code}". Known codes: ${campaigns.map((x) => x.code).join(", ")}.`,
      };
    return { campaign: c };
  };
  const proposals: TaskProposal[] = [];
  const toolLog: { name: string; args: ToolArgs; result: unknown }[] = [];

  async function runTool(name: string, args: ToolArgs): Promise<unknown> {
    switch (name) {
      case "get_overview": {
        const { from, to } = range(args);
        const [k, targets, daily] = await Promise.all([
          fetchKpis(client, from, to),
          fetchTargetProgress(client, from, to),
          fetchDailyFunnel(client, from, to),
        ]);
        const f = funnels(k);
        const latest = latestTargets(targets);
        const spendTarget = latest.find((t) => t.metric === "spend");
        const attendeeTarget = latest.find((t) => t.metric === "verified_attendees");
        return {
          period: { from, to },
          data_extent: extent,
          platform_reported_campaign_funnel: f.campaign,
          campaign_funnel_weakest_stage: f.campaignBottleneck?.label ?? null,
          first_party_festival_funnel: f.festival,
          festival_funnel_weakest_stage: f.festivalBottleneck?.label ?? null,
          website_visits_tracked: k.website_visits,
          platform_reported_reach: k.campaign_reach_reported,
          platform_conversions: k.platform_conversions,
          platform_reported_ad_spend_inr: k.ad_spend_reported,
          recorded_expenses_inr: k.expenses_actual,
          planned_budget_inr: k.budget_planned,
          budget_used_pct: ratio(k.expenses_actual, k.budget_planned),
          show_up_rate: ratio(k.verified_attendees, k.unique_registrations),
          cost_per_registration_inr: ratio(k.expenses_actual, k.unique_registrations),
          cost_per_verified_attendee_inr: ratio(k.expenses_actual, k.verified_attendees),
          targets: latest.map((t) => ({
            metric: METRIC_LABELS[t.metric] ?? t.metric,
            current_version: {
              label: t.current.label,
              effective_from: t.current.effective_from,
              target: t.current.target_value,
              actual: t.current.actual_value,
              attainment: t.attainment,
            },
            earlier_versions: t.earlier.map((e) => ({
              label: e.label,
              effective_from: e.effective_from,
              target: e.target_value,
            })),
          })),
          projection: projectOutcome(
            k,
            daily,
            attendeeTarget?.current.period_end ?? spendTarget?.current.period_end ?? null,
            todayIST(),
          ),
          website_visits_note: k.website_visits
            ? undefined
            : "No website visits are tracked in this period (site tracking stores page loads on the festival site only).",
        };
      }
      case "get_campaign_performance": {
        const { from, to } = range(args);
        const sel = campaignFor(args.campaign_code);
        if ("error" in sel) return { error: sel.error };
        const rows = analyseCampaigns(await fetchCampaignRollup(client, from, to));
        const picked = sel.campaign ? rows.filter((r) => r.campaign_id === sel.campaign!.id) : rows;
        return {
          period: { from, to },
          note: "attributed_* are first-party outcomes attributed to the campaign; expenses are recorded ledger spend; impressions/reach/clicks/sessions/starts/platform spend are platform-reported.",
          campaigns: picked.map((r) => ({
            name: r.name,
            code: r.code,
            channel: r.channel,
            status: r.status,
            owner: r.owner_name,
            impressions: r.impressions,
            reach_reported: r.campaign_reach_reported,
            clicks: r.clicks,
            landing_page_sessions: r.landing_page_sessions,
            registration_starts: r.registration_starts,
            platform_reported_spend_inr: r.ad_spend_reported,
            attributed_identified: r.attributed_identified,
            attributed_registrations: r.attributed_registrations,
            attributed_verified_attendees: r.attributed_attendees,
            recorded_expenses_inr: r.expenses_actual,
            planned_budget_inr: r.budget_planned || null,
            ctr: r.ctr,
            click_to_session: r.clickToSession,
            session_to_start: r.sessionToStart,
            start_to_registration: r.startToRegistration,
            show_up_rate: r.showUp,
            cost_per_registration_inr: r.costPerRegistration,
            cost_per_verified_attendee_inr: r.costPerAttendee,
            share_of_attributed_registrations: r.shareOfRegistrations,
            share_of_recorded_expenses: r.shareOfSpend,
            weakest_stage_vs_portfolio: r.bottleneck,
            verdict: r.verdict,
            verdict_reason: r.verdictReason,
          })),
        };
      }
      case "get_trend": {
        const { from, to } = range(args);
        const sel = campaignFor(args.campaign_code);
        if ("error" in sel) return { error: sel.error };
        const daily = await fetchDailyFunnel(client, from, to, sel.campaign?.id ?? null);
        const week = args.granularity !== "day";
        const buckets = new Map<string, TrendBucket>();
        for (const d of daily) {
          const key = week ? weekStart(d.day) : d.day;
          const b = buckets.get(key) ?? {
            period_start: key,
            clicks: 0,
            landing_page_sessions: 0,
            registration_starts: 0,
            identified_people: 0,
            unique_registrations: 0,
            verified_attendees: 0,
            recorded_expenses_inr: 0,
          };
          b.clicks += d.clicks;
          b.landing_page_sessions += d.landing_page_sessions;
          b.registration_starts += d.registration_starts;
          b.identified_people += d.identified_people;
          b.unique_registrations += d.unique_registrations;
          b.verified_attendees += d.verified_attendees;
          b.recorded_expenses_inr += d.expenses_actual;
          buckets.set(key, b);
        }
        const series = [...buckets.values()].filter(
          (b) =>
            b.clicks ||
            b.landing_page_sessions ||
            b.registration_starts ||
            b.identified_people ||
            b.unique_registrations ||
            b.verified_attendees ||
            b.recorded_expenses_inr,
        );
        return {
          period: { from, to },
          scope: sel.campaign
            ? `campaign ${sel.campaign.name} (attributed outcomes)`
            : "festival totals",
          granularity: week ? "week (Monday start)" : "day",
          series: series.slice(-120),
          note: series.length ? undefined : "No activity in this period.",
        };
      }
      case "get_campaigns":
        return { campaigns: campaigns.map(({ id: _id, ...c }) => c) };
      case "get_budget": {
        const { from, to } = range(args);
        const [lines, expenses, k] = await Promise.all([
          client
            .from("budget_lines")
            .select("id, name, category, campaign_id, planned_amount")
            .then((r) => (r.data ?? []) as BudgetLine[]),
          client
            .from("expenses")
            .select("budget_line_id, campaign_id, amount, spent_on")
            .gte("spent_on", from)
            .lte("spent_on", to)
            .then((r) => (r.data ?? []) as Expense[]),
          fetchKpis(client, from, to),
        ]);
        const byLine = new Map<string, number>();
        const byCampaign = new Map<string, number>();
        for (const e of expenses) {
          byLine.set(e.budget_line_id, (byLine.get(e.budget_line_id) ?? 0) + Number(e.amount));
          const cid = e.campaign_id ?? "unassigned";
          byCampaign.set(cid, (byCampaign.get(cid) ?? 0) + Number(e.amount));
        }
        return {
          period_for_expenses: { from, to },
          budget_lines: lines.map((l) => ({
            name: l.name,
            category: l.category,
            campaign: l.campaign_id ? (byId.get(l.campaign_id)?.name ?? null) : null,
            planned_inr: Number(l.planned_amount),
            recorded_expenses_inr: byLine.get(l.id) ?? 0,
            remaining_inr: Number(l.planned_amount) - (byLine.get(l.id) ?? 0),
          })),
          recorded_expenses_by_campaign_inr: [...byCampaign.entries()].map(([cid, amount]) => ({
            campaign:
              cid === "unassigned" ? "Not tagged to a campaign" : (byId.get(cid)?.name ?? cid),
            amount,
          })),
          total_planned_inr: lines.reduce((s, l) => s + Number(l.planned_amount), 0),
          total_recorded_expenses_inr: expenses.reduce((s, e) => s + Number(e.amount), 0),
          platform_reported_ad_spend_inr: k.ad_spend_reported,
          note: "Planned budget lines are not dated, so 'remaining' compares the full plan with expenses in this period. Platform-reported spend is separate and not an expense.",
        };
      }
      case "get_tasks": {
        let q = client
          .from("tasks")
          .select(
            "title, description, status, priority, due_date, campaign_id, assignee_id, completed_at, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(200);
        if (args.status === "open") q = q.neq("status", "done");
        else if (typeof args.status === "string") q = q.eq("status", args.status);
        const sel = campaignFor(args.campaign_code);
        if ("error" in sel) return { error: sel.error };
        if (sel.campaign) q = q.eq("campaign_id", sel.campaign.id);
        const { data, error } = await q;
        if (error) throw error;
        const today = todayIST();
        const tasks = (data ?? []) as Task[];
        return {
          count: tasks.length,
          tasks: tasks.map((t) => ({
            title: t.title,
            description: t.description?.slice(0, 300) ?? null,
            status: t.status,
            priority: t.priority,
            due_date: t.due_date,
            overdue: !!t.due_date && t.status !== "done" && t.due_date < today,
            campaign: t.campaign_id ? (byId.get(t.campaign_id)?.name ?? null) : null,
            assigned: !!t.assignee_id,
            completed_at: t.completed_at,
          })),
        };
      }
      case "calculate": {
        try {
          return { expression: args.expression, result: calculate(String(args.expression ?? "")) };
        } catch (e) {
          return { error: e instanceof Error ? e.message : String(e) };
        }
      }
      case "propose_task": {
        if (proposals.length >= 3) return { error: "At most 3 task proposals per answer." };
        const sel = campaignFor(args.campaign_code);
        if ("error" in sel) return { error: sel.error };
        const priority = ["low", "medium", "high"].includes(String(args.priority))
          ? (args.priority as TaskProposal["priority"])
          : "medium";
        const p: TaskProposal = {
          id: `p${proposals.length + 1}`,
          title: String(args.title ?? "")
            .trim()
            .slice(0, 200),
          description: String(args.description ?? "")
            .trim()
            .slice(0, 2000),
          priority,
          due_date: isDate(args.due_date) ? args.due_date : null,
          campaign_id: sel.campaign?.id ?? null,
          campaign_name: sel.campaign?.name ?? null,
          rationale: String(args.rationale ?? "")
            .trim()
            .slice(0, 1000),
        };
        if (!p.title) return { error: "A title is required." };
        proposals.push(p);
        return {
          status: "proposed — waiting for the user's confirmation in the app; not created yet",
          proposal_id: p.id,
        };
      }
      default:
        return { error: `Unknown tool ${name}` };
    }
  }

  const contents: GeminiContent[] = [
    ...input.history
      .slice(-12)
      .map((m) => ({ role: m.role, parts: [{ text: m.text.slice(0, 6000) }] })),
    { role: "user", parts: [{ text: input.question }] },
  ];

  // Results of calls already made in this answer, so a repeated call is not run again.
  const seen = new Set<string>();
  let answer = "";
  // Round 0..MAX_TOOL_ROUNDS-1 may call tools; the last round, or any round
  // when time or the tool-call budget runs low, must answer in text.
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_ROUND_MS) throw new AnalystError(TIMEOUT_MESSAGE, "deadline");
    const final =
      round === MAX_TOOL_ROUNDS ||
      remaining < FINAL_ANSWER_RESERVE_MS ||
      toolLog.length >= MAX_TOOL_CALLS;

    state.stage = `calling the AI (step ${round + 1})`;
    const response = await callGemini(
      apiKey,
      {
        systemInstruction: { parts: [{ text: systemPrompt(input.period, extent) }] },
        contents,
        tools: [{ functionDeclarations: TOOLS }],
        toolConfig: { functionCallingConfig: { mode: final ? "NONE" : "AUTO" } },
      },
      { req, model, round: round + 1, deadline, final },
    );
    const content = response.candidates?.[0]?.content;
    if (!content?.parts?.length) {
      log("warn", req, "gemini_empty", {
        round: round + 1,
        finish: response.candidates?.[0]?.finishReason ?? null,
        blocked: response.promptFeedback?.blockReason ?? null,
      });
      answer = response.promptFeedback?.blockReason
        ? `I can't answer that (blocked: ${response.promptFeedback.blockReason}).`
        : "I couldn't produce an answer. Please try rephrasing the question.";
      break;
    }
    const text = content.parts
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    const calls = content.parts.filter((p) => p.functionCall);
    // A final round that still asks for tools is not continued: keep its text.
    if (!calls.length || final) {
      answer = text;
      break;
    }
    contents.push({ role: "model", parts: content.parts });

    // Gemini expects one response per call, so over-limit or repeated calls get
    // a short refusal instead of being run.
    state.stage = `reading data (step ${round + 1})`;
    const responses: GeminiPart[] = [];
    for (const [i, part] of calls.entries()) {
      const call = part.functionCall!;
      const args = call.args ?? {};
      const key = `${call.name}:${JSON.stringify(args)}`;
      const toolStarted = Date.now();
      let result: unknown;
      let outcome: "ok" | "error" | "repeat" | "skipped" = "ok";
      if (i >= MAX_CALLS_PER_ROUND || toolLog.length >= MAX_TOOL_CALLS) {
        outcome = "skipped";
        result = {
          error: "Tool-call limit reached for this answer. Answer with the data you already have.",
        };
      } else if (call.name !== "propose_task" && seen.has(key)) {
        outcome = "repeat";
        result = {
          error:
            "You already called this tool with the same arguments in this answer. Use that earlier result; do not call it again.",
        };
      } else {
        seen.add(key);
        try {
          result = await withTimeout(
            runTool(call.name, args),
            Math.min(TOOL_TIMEOUT_MS, Math.max(1_000, deadline - Date.now() - MIN_ROUND_MS)),
            "tool",
            "This data query took too long and was stopped.",
          );
        } catch (e) {
          outcome = "error";
          result = { error: errorText(e) };
        }
        toolLog.push({ name: call.name, args, result });
      }
      log(outcome === "ok" ? "info" : "warn", req, "tool", {
        round: round + 1,
        name: call.name,
        outcome,
        ms: Date.now() - toolStarted,
        error:
          outcome === "error"
            ? JSON.stringify(errorText((result as { error: unknown }).error))
            : undefined,
      });
      responses.push({
        functionResponse: {
          name: call.name,
          ...(call.id ? { id: call.id } : {}),
          response: { result },
        },
      });
    }
    contents.push({ role: "user", parts: responses });
  }
  if (!answer)
    answer = "I couldn't produce an answer. Please try again or ask a narrower question.";

  // Audit trail: the question, the period, every tool call with its data, and the
  // answer. Best effort: a slow or failed insert is logged, not shown to the user.
  state.stage = "saving the audit record";
  const auditStarted = Date.now();
  try {
    const { error } = await withTimeout(
      client.from("ai_analyses").insert({
        question: input.question.slice(0, 2000),
        period_start: input.period.from,
        period_end: input.period.to,
        data_snapshot: { tools: toolLog, proposals },
        answer,
        model,
      }),
      AUDIT_TIMEOUT_MS,
      "audit",
      "Audit insert timed out.",
    );
    if (error) throw error;
    log("info", req, "audit_ok", { ms: Date.now() - auditStarted });
  } catch (e) {
    log("warn", req, "audit_failed", {
      ms: Date.now() - auditStarted,
      error: JSON.stringify(errorText(e)),
    });
  }

  return {
    answer,
    proposals,
    toolCalls: toolLog.map(({ name, args }) => ({ name, args: JSON.stringify(args) })),
    model,
  };
}

interface TrendBucket {
  period_start: string;
  clicks: number;
  landing_page_sessions: number;
  registration_starts: number;
  identified_people: number;
  unique_registrations: number;
  verified_attendees: number;
  recorded_expenses_inr: number;
}

function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  return addDays(day, -offset);
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: ToolArgs; id?: string };
  functionResponse?: { name: string; id?: string; response: unknown };
}
interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}
interface GeminiResponse {
  candidates?: { content?: GeminiContent; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/**
 * One Gemini generateContent request with a hard timeout (headers and body).
 * Retries once on 429/5xx or a network failure, only if enough time is left;
 * never retries a timeout, because a second slow call would exceed the deadline.
 */
async function callGemini(
  apiKey: string,
  body: Record<string, unknown>,
  ctx: { req: string; model: string; round: number; deadline: number; final: boolean },
): Promise<GeminiResponse> {
  const maxAttempts = 2;
  for (let attempt = 1; ; attempt++) {
    const remaining = ctx.deadline - Date.now();
    if (remaining < MIN_ROUND_MS) throw new AnalystError(TIMEOUT_MESSAGE, "gemini");
    const timeout = Math.min(GEMINI_CALL_TIMEOUT_MS, remaining - 2_000);
    const callStarted = Date.now();
    let status = 0;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${ctx.model}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            ...body,
            // Low thinking keeps each round to seconds instead of tens of seconds;
            // the tools do the heavy lifting and the arithmetic.
            generationConfig: { thinkingConfig: { thinkingLevel: "low" } },
          }),
          signal: AbortSignal.timeout(timeout),
        },
      );
      status = res.status;
      if (res.ok) {
        const json = (await res.json()) as GeminiResponse;
        log("info", ctx.req, "gemini", {
          round: ctx.round,
          attempt,
          final: ctx.final,
          status,
          ms: Date.now() - callStarted,
          calls: json.candidates?.[0]?.content?.parts?.filter((p) => p.functionCall).length ?? 0,
          finish: json.candidates?.[0]?.finishReason ?? null,
        });
        return json;
      }
      // Google's error text names the problem (quota, bad request); it never echoes the key.
      const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
      log("warn", ctx.req, "gemini_http_error", {
        round: ctx.round,
        attempt,
        status,
        ms: Date.now() - callStarted,
        detail: JSON.stringify(detail),
      });
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      log("warn", ctx.req, timedOut ? "gemini_timeout" : "gemini_network_error", {
        round: ctx.round,
        attempt,
        ms: Date.now() - callStarted,
        error: timedOut ? undefined : JSON.stringify(errorText(e)),
      });
      if (timedOut)
        throw new AnalystError(
          `The AI service did not answer within ${Math.round(timeout / 1000)} seconds. Please try again, or ask a narrower question.`,
          "gemini",
        );
    }
    const retryable = status === 0 || status === 429 || status >= 500;
    if (retryable && attempt < maxAttempts && ctx.deadline - Date.now() > FINAL_ANSWER_RESERVE_MS) {
      await new Promise((r) => setTimeout(r, 2_000));
      continue;
    }
    if (status === 429)
      throw new AnalystError(
        "The AI service is rate-limited right now. Please wait a minute and try again.",
        "gemini",
      );
    if (status === 0)
      throw new AnalystError("Could not reach the AI service. Please try again.", "gemini");
    throw new AnalystError(
      `The AI service returned an error (${status}). Please try again.`,
      "gemini",
    );
  }
}
