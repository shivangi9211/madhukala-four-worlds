// Pure calculations shared by the dashboard and the AI analyst, so both show
// the same numbers. Metric families are never added together:
//   * platform-reported campaign metrics (impressions, reach, clicks, sessions,
//     registration starts, platform conversions, platform spend)
//   * first-party festival outcomes (identified people, unique registrations,
//     verified attendees), where festival totals and campaign attribution are
//     separate records
//   * recorded expenses (finance ledger), compared with the planned budget
import { daysBetween } from "./format";
import type { CampaignRollup, DailyFunnel, Kpis, TargetProgress } from "./types";

export const ratio = (a: number | null | undefined, b: number | null | undefined): number | null =>
  a == null || b == null || !b ? null : a / b;

/** Scale / change / stop rules. Shown in the dashboard and given to the AI analyst. */
export const DECISION_RULES = {
  minSpendForVerdict: 20000,
  minRegistrationsForVerdict: 50,
  scale: { maxCostPerAttendee: 110, minShowUp: 0.75 },
  change: { maxCostPerAttendee: 170, minShowUp: 0.65 },
  stop: { maxCostPerAttendee: 300, minShowUp: 0.45 },
  // Before the festival there are no verified attendees, so cost per registration is used.
  preEvent: {
    scaleMaxCostPerRegistration: 90,
    changeMaxCostPerRegistration: 130,
    stopMaxCostPerRegistration: 170,
  },
} as const;

export const DECISION_RULES_TEXT = [
  `Too early: less than ₹${DECISION_RULES.minSpendForVerdict.toLocaleString("en-IN")} recorded spend and fewer than ${DECISION_RULES.minRegistrationsForVerdict} attributed registrations.`,
  `Scale: cost per verified attendee ≤ ₹${DECISION_RULES.scale.maxCostPerAttendee} and show-up ≥ ${DECISION_RULES.scale.minShowUp * 100}%.`,
  `Stop: cost per verified attendee > ₹${DECISION_RULES.stop.maxCostPerAttendee} or show-up < ${DECISION_RULES.stop.minShowUp * 100}%.`,
  `Change: cost per verified attendee > ₹${DECISION_RULES.change.maxCostPerAttendee} or show-up < ${DECISION_RULES.change.minShowUp * 100}%.`,
  "Keep: everything in between.",
  `Before any verified attendees exist: scale at cost per registration ≤ ₹${DECISION_RULES.preEvent.scaleMaxCostPerRegistration}, change above ₹${DECISION_RULES.preEvent.changeMaxCostPerRegistration}, stop above ₹${DECISION_RULES.preEvent.stopMaxCostPerRegistration}.`,
];

export type Verdict = "scale" | "keep" | "change" | "stop" | "too_early";

export interface CampaignAnalysis extends CampaignRollup {
  ctr: number | null;
  clickToSession: number | null;
  sessionToStart: number | null;
  startToRegistration: number | null;
  showUp: number | null;
  costPerRegistration: number | null;
  costPerAttendee: number | null;
  budgetUsed: number | null;
  shareOfRegistrations: number | null;
  shareOfSpend: number | null;
  verdict: Verdict;
  verdictReason: string;
  bottleneck: { stage: string; rate: number; portfolioRate: number } | null;
}

const STAGES = [
  { key: "ctr", label: "Impression → click (platform)" },
  { key: "clickToSession", label: "Click → landing session (platform)" },
  { key: "sessionToStart", label: "Session → registration start (platform)" },
  { key: "startToRegistration", label: "Registration start → unique registration" },
  { key: "showUp", label: "Registration → verified attendee" },
] as const;

function stageRates(r: {
  impressions: number;
  clicks: number;
  landing_page_sessions: number;
  registration_starts: number;
  attributed_registrations: number;
  attributed_attendees: number;
}) {
  return {
    ctr: ratio(r.clicks, r.impressions),
    clickToSession: ratio(r.landing_page_sessions, r.clicks),
    sessionToStart: ratio(r.registration_starts, r.landing_page_sessions),
    startToRegistration: ratio(r.attributed_registrations, r.registration_starts),
    showUp: ratio(r.attributed_attendees, r.attributed_registrations),
  };
}

export function analyseCampaigns(rows: CampaignRollup[]): CampaignAnalysis[] {
  const sum = (k: keyof CampaignRollup) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const portfolio = stageRates({
    impressions: sum("impressions"),
    clicks: sum("clicks"),
    landing_page_sessions: sum("landing_page_sessions"),
    registration_starts: sum("registration_starts"),
    attributed_registrations: sum("attributed_registrations"),
    attributed_attendees: sum("attributed_attendees"),
  });
  const totalRegs = sum("attributed_registrations");
  const totalSpend = sum("expenses_actual");
  const anyAttendees = sum("attributed_attendees") > 0;

  return rows.map((r) => {
    const rates = stageRates(r);
    const spend = r.expenses_actual;
    const costPerRegistration = ratio(spend, r.attributed_registrations);
    const costPerAttendee = r.attributed_attendees ? spend / r.attributed_attendees : null;
    const { verdict, verdictReason } = decide(
      r,
      rates.showUp,
      costPerRegistration,
      costPerAttendee,
      anyAttendees,
    );

    let bottleneck: CampaignAnalysis["bottleneck"] = null;
    let worst = Infinity;
    for (const s of STAGES) {
      const rate = rates[s.key];
      const base = portfolio[s.key];
      if (rate == null || base == null || base === 0) continue;
      const rel = rate / base;
      if (rel < worst) {
        worst = rel;
        bottleneck = { stage: s.label, rate, portfolioRate: base };
      }
    }
    if (bottleneck && worst >= 0.95) bottleneck = null; // no stage meaningfully below the portfolio

    return {
      ...r,
      ...rates,
      costPerRegistration,
      costPerAttendee,
      budgetUsed: ratio(spend, r.budget_planned),
      shareOfRegistrations: ratio(r.attributed_registrations, totalRegs),
      shareOfSpend: ratio(spend, totalSpend),
      verdict,
      verdictReason,
      bottleneck,
    };
  });
}

function decide(
  r: CampaignRollup,
  showUp: number | null,
  cpr: number | null,
  cpa: number | null,
  anyAttendees: boolean,
): { verdict: Verdict; verdictReason: string } {
  const R = DECISION_RULES;
  const spend = r.expenses_actual;
  if (spend < R.minSpendForVerdict && r.attributed_registrations < R.minRegistrationsForVerdict) {
    return {
      verdict: "too_early",
      verdictReason: "Not enough spend or registrations yet to judge.",
    };
  }
  const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
  if (!anyAttendees) {
    if (cpr == null)
      return {
        verdict: "stop",
        verdictReason: `${rupees(spend)} spent with no attributed registrations.`,
      };
    if (cpr > R.preEvent.stopMaxCostPerRegistration)
      return {
        verdict: "stop",
        verdictReason: `Cost per registration ${rupees(cpr)} is above ${rupees(R.preEvent.stopMaxCostPerRegistration)}.`,
      };
    if (cpr > R.preEvent.changeMaxCostPerRegistration)
      return {
        verdict: "change",
        verdictReason: `Cost per registration ${rupees(cpr)} is above ${rupees(R.preEvent.changeMaxCostPerRegistration)}.`,
      };
    if (cpr <= R.preEvent.scaleMaxCostPerRegistration)
      return {
        verdict: "scale",
        verdictReason: `Cost per registration ${rupees(cpr)} is at or below ${rupees(R.preEvent.scaleMaxCostPerRegistration)}.`,
      };
    return {
      verdict: "keep",
      verdictReason: `Cost per registration ${rupees(cpr)} is within the keep range.`,
    };
  }
  const sp = showUp == null ? "no registrations" : `show-up ${(showUp * 100).toFixed(1)}%`;
  if (cpa == null)
    return {
      verdict: "stop",
      verdictReason: `${rupees(spend)} spent with no verified attendees (${sp}).`,
    };
  if (cpa > R.stop.maxCostPerAttendee || (showUp ?? 0) < R.stop.minShowUp)
    return { verdict: "stop", verdictReason: `Cost per verified attendee ${rupees(cpa)}, ${sp}.` };
  if (cpa > R.change.maxCostPerAttendee || (showUp ?? 0) < R.change.minShowUp)
    return {
      verdict: "change",
      verdictReason: `Cost per verified attendee ${rupees(cpa)}, ${sp}.`,
    };
  if (cpa <= R.scale.maxCostPerAttendee && (showUp ?? 0) >= R.scale.minShowUp)
    return { verdict: "scale", verdictReason: `Cost per verified attendee ${rupees(cpa)}, ${sp}.` };
  return { verdict: "keep", verdictReason: `Cost per verified attendee ${rupees(cpa)}, ${sp}.` };
}

export interface FunnelStage {
  label: string;
  value: number;
  rateFromPrevious: number | null;
}

/** Two separate funnels: platform-reported campaign activity, and first-party festival outcomes. */
export function funnels(k: Kpis) {
  const build = (stages: [string, number][]): FunnelStage[] =>
    stages.map(([label, value], i) => ({
      label,
      value,
      rateFromPrevious: i ? ratio(value, stages[i - 1]?.[1]) : null,
    }));
  const campaign = build([
    ["Impressions", k.campaign_impressions],
    ["Clicks", k.campaign_clicks],
    ["Landing-page sessions", k.landing_page_sessions],
    ["Registration starts", k.registration_starts],
  ]);
  const festival = build([
    ["Identified people", k.identified_people],
    ["Unique registrations", k.unique_registrations],
    ["Verified attendees", k.verified_attendees],
  ]);
  const weakest = (f: FunnelStage[]) =>
    f
      .slice(1)
      .reduce<FunnelStage | null>(
        (w, s) =>
          s.rateFromPrevious != null &&
          (w == null || s.rateFromPrevious < (w.rateFromPrevious ?? 1))
            ? s
            : w,
        null,
      );
  return {
    campaign,
    festival,
    campaignBottleneck: weakest(campaign),
    festivalBottleneck: weakest(festival),
  };
}

/** Latest target version per metric (by effective date), plus the earlier versions. */
export function latestTargets(rows: TargetProgress[]) {
  const festival = rows.filter((r) => r.campaign_id == null);
  const byMetric = new Map<string, TargetProgress[]>();
  for (const r of festival) byMetric.set(r.metric, [...(byMetric.get(r.metric) ?? []), r]);
  return [...byMetric.entries()].flatMap(([metric, list]) => {
    const [current, ...earlier] = [...list].sort((a, b) =>
      (b.effective_from ?? "").localeCompare(a.effective_from ?? ""),
    );
    return current
      ? [
          {
            metric,
            current,
            earlier,
            attainment: ratio(current.actual_value, current.target_value),
          },
        ]
      : [];
  });
}

export interface Projection {
  status: "final" | "projected" | "not_started";
  lastDataDay: string | null;
  targetEnd: string | null;
  daysRemaining: number;
  registrationRunRatePerDay: number | null;
  projectedRegistrations: number | null;
  observedShowUp: number | null;
  projectedAttendees: number | null;
  note: string;
}

/**
 * Projected outcome at the end of the target period: registrations grow at the
 * average daily rate of the last 14 days with data, and attendees follow the
 * show-up rate observed so far. Without observed attendees the attendee
 * projection is left empty instead of assumed.
 */
export function projectOutcome(
  k: Kpis,
  daily: DailyFunnel[],
  targetEnd: string | null,
  today: string,
): Projection {
  const withData = daily.filter(
    (d) => d.unique_registrations > 0 || d.verified_attendees > 0 || d.identified_people > 0,
  );
  const lastDataDay = withData.at(-1)?.day ?? null;
  const observedShowUp = k.verified_attendees
    ? ratio(k.verified_attendees, k.unique_registrations)
    : null;
  if (!lastDataDay || !targetEnd) {
    return {
      status: "not_started",
      lastDataDay,
      targetEnd,
      daysRemaining: 0,
      registrationRunRatePerDay: null,
      projectedRegistrations: null,
      observedShowUp,
      projectedAttendees: null,
      note: "No outcome data or no target end date in this period.",
    };
  }
  const from = today > lastDataDay ? today : lastDataDay;
  const daysRemaining = Math.max(0, daysBetween(from, targetEnd));
  if (daysRemaining === 0) {
    return {
      status: "final",
      lastDataDay,
      targetEnd,
      daysRemaining,
      registrationRunRatePerDay: null,
      projectedRegistrations: k.unique_registrations,
      observedShowUp,
      projectedAttendees: k.verified_attendees,
      note: "The target period has ended, so the projection equals the recorded actuals.",
    };
  }
  const recent = daily.filter((d) => daysBetween(d.day, lastDataDay) < 14);
  const runRate = recent.reduce((s, d) => s + d.unique_registrations, 0) / 14;
  const projectedRegistrations = Math.round(k.unique_registrations + runRate * daysRemaining);
  const projectedAttendees =
    observedShowUp == null ? null : Math.round(projectedRegistrations * observedShowUp);
  return {
    status: "projected",
    lastDataDay,
    targetEnd,
    daysRemaining,
    registrationRunRatePerDay: runRate,
    projectedRegistrations,
    observedShowUp,
    projectedAttendees,
    note:
      observedShowUp == null
        ? "Registrations are projected from the last 14 days' run rate. There are no verified attendees yet, so attendance is not projected."
        : "Registrations are projected from the last 14 days' run rate; attendees use the show-up rate observed so far.",
  };
}

export const METRIC_LABELS: Record<string, string> = {
  website_visits: "Website visits",
  campaign_reach: "Campaign reach (platform-reported)",
  campaign_clicks: "Campaign clicks (platform-reported)",
  identified_people: "Identified people",
  unique_registrations: "Unique registrations",
  verified_attendees: "Verified attendees",
  spend: "Recorded expenses vs approved budget",
};
