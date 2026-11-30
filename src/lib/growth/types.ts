// Row types for the Growth Command Center tables and functions
// (docs/growth-command-center/sql). The generated Supabase types file is empty
// because this schema is applied by scripts/apply-growth-sql.mjs, so the shapes
// are declared here by hand and kept in line with the SQL.

export type AppRole = "admin" | "marketing" | "finance" | "viewer";
export type CampaignStatus = "draft" | "active" | "paused" | "completed";
export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type OutcomeMetric = "identified_people" | "unique_registrations" | "verified_attendees";
export type TargetMetric =
  | "website_visits"
  | "campaign_reach"
  | "campaign_clicks"
  | "identified_people"
  | "unique_registrations"
  | "verified_attendees"
  | "spend";

export const CHANNELS = [
  "ambassadors",
  "paid_social",
  "creators",
  "college_partners",
  "referrals",
  "organic",
  "community",
  "instagram",
  "facebook",
  "google_ads",
  "youtube",
  "email",
  "whatsapp",
  "influencer",
  "offline",
  "other",
] as const;
export type Channel = (typeof CHANNELS)[number];

export const BUDGET_CATEGORIES = [
  "marketing",
  "production",
  "venue",
  "artists",
  "operations",
  "other",
] as const;

export interface Campaign {
  id: string;
  name: string;
  code: string;
  channel: Channel;
  status: CampaignStatus;
  objective: string | null;
  target_audience: string | null;
  owner_name: string | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  assignee_id: string | null;
  campaign_id: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface BudgetLine {
  id: string;
  name: string;
  category: (typeof BUDGET_CATEGORIES)[number];
  campaign_id: string | null;
  planned_amount: number;
  notes: string | null;
}

export interface Expense {
  id: string;
  budget_line_id: string;
  campaign_id: string | null;
  amount: number;
  spent_on: string;
  vendor: string | null;
  description: string | null;
}

export interface Target {
  id: string;
  metric: TargetMetric;
  campaign_id: string | null;
  period_start: string;
  period_end: string;
  target_value: number;
  label: string | null;
  effective_from: string | null;
  notes: string | null;
}

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
}

export interface Kpis {
  website_visits: number;
  campaign_impressions: number;
  campaign_reach_reported: number;
  campaign_clicks: number;
  landing_page_sessions: number;
  registration_starts: number;
  platform_conversions: number;
  identified_people: number;
  unique_registrations: number;
  verified_attendees: number;
  ad_spend_reported: number | null;
  expenses_actual: number;
  budget_planned: number;
}

export interface CampaignRollup {
  campaign_id: string;
  name: string;
  code: string;
  channel: string;
  status: CampaignStatus;
  owner_name: string | null;
  impressions: number;
  campaign_reach_reported: number;
  clicks: number;
  landing_page_sessions: number;
  registration_starts: number;
  platform_conversions: number;
  ad_spend_reported: number | null;
  website_visits: number;
  attributed_identified: number;
  attributed_registrations: number;
  attributed_attendees: number;
  budget_planned: number;
  expenses_actual: number;
}

export interface DailyFunnel {
  day: string;
  impressions: number;
  campaign_reach_reported: number;
  clicks: number;
  landing_page_sessions: number;
  registration_starts: number;
  identified_people: number;
  unique_registrations: number;
  verified_attendees: number;
  expenses_actual: number;
  website_visits: number;
}

export interface TargetProgress {
  target_id: string;
  metric: TargetMetric;
  campaign_id: string | null;
  label: string | null;
  effective_from: string | null;
  period_start: string;
  period_end: string;
  target_value: number;
  actual_value: number;
}

/** A task suggested by the AI analyst; created only after the user confirms it. */
export interface TaskProposal {
  id: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  due_date: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  rationale: string;
}
