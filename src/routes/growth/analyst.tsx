import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bot, Check, Database, RotateCcw, Send, X } from "lucide-react";
import { askAnalyst } from "@/lib/growth/analyst.functions";
import type { TaskProposal } from "@/lib/growth/types";
import { db } from "@/lib/growth/db";
import { errorMessage, shortDate } from "@/lib/growth/format";
import { PERMISSIONS, useGrowthAuth } from "@/lib/growth/auth";
import { PeriodPicker, usePeriod } from "@/components/growth/period";
import { Markdown } from "@/components/growth/markdown";
import { Note, PageHeader } from "@/components/growth/ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/growth/analyst")({
  head: () => ({ meta: [{ title: "AI Analyst — Growth Command Center" }] }),
  component: AnalystPage,
});

type ProposalState = TaskProposal & { state: "pending" | "created" | "dismissed" };
interface Message {
  role: "user" | "model";
  text: string;
  error?: boolean;
  proposals?: ProposalState[];
  toolCalls?: { name: string; args: string }[];
  period?: { from: string; to: string };
}

const STORAGE_KEY = "growth.analyst.conversation";
const SUGGESTIONS = [
  "Which campaigns should we scale, change or stop, and why?",
  "Where is the biggest bottleneck in our funnel?",
  "Are we on track against the revised targets?",
  "How did Paid Social perform in March compared with February?",
  "How many attendees came from IIT Bombay hostels?",
  "Turn your top recommendation into tasks.",
];

const TOOL_LABELS: Record<string, string> = {
  get_overview: "Festival KPIs, funnels, targets and projection",
  get_campaign_performance: "Campaign performance",
  get_trend: "Trend",
  get_campaigns: "Campaign records",
  get_budget: "Budget and expenses",
  get_tasks: "Tasks",
  calculate: "Calculation",
  propose_task: "Task proposal",
};

function loadConversation(): Message[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const CLIENT_TIMEOUT_MS = 180_000;
const CLIENT_TIMEOUT_MESSAGE =
  "No answer arrived in time. Please try again, or ask a narrower question.";

/** Turns any failure into a sentence a user can act on (hosting error pages included). */
function analystError(e: unknown): string {
  const text = errorMessage(e);
  if (
    /error occurred with your deployment|FUNCTION_INVOCATION_TIMEOUT|504|Gateway Time-?out|<html/i.test(
      text,
    )
  )
    return "The analyst server stopped before answering. Please try again in a moment, or ask a narrower question.";
  if (/failed to fetch|networkerror|load failed/i.test(text))
    return "Could not reach the analyst. Check your connection and try again.";
  return text || "Something went wrong. Please try again.";
}

function AnalystPage() {
  const ask = useServerFn(askAnalyst);
  const { period } = usePeriod();
  const { has } = useGrowthAuth();
  const canCreateTasks = has(...PERMISSIONS.editTasks);
  const qc = useQueryClient();
  const [messages, setMessages] = useState<Message[]>(loadConversation);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      /* storage unavailable */
    }
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 8000) }));
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setBusy(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // The server stops itself after about 150 s; this is a safety net so the
      // loading state can never hang if the response is lost on the way.
      const res = await Promise.race([
        ask({ data: { question: q, history: history.slice(-24), period } }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(CLIENT_TIMEOUT_MESSAGE)), CLIENT_TIMEOUT_MS);
        }),
      ]);
      setMessages((prev) => [
        ...prev,
        {
          role: "model",
          text: res.answer,
          toolCalls: res.toolCalls,
          period,
          proposals: res.proposals.map((p) => ({ ...p, state: "pending" as const })),
        },
      ]);
    } catch (e) {
      setMessages((prev) => [...prev, { role: "model", text: analystError(e), error: true }]);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  async function createTask(msgIndex: number, p: ProposalState) {
    const { error } = await db.from("tasks").insert({
      title: p.title,
      description: [p.description, p.rationale ? `Why (AI analyst): ${p.rationale}` : ""]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 2000),
      priority: p.priority,
      due_date: p.due_date,
      campaign_id: p.campaign_id,
      status: "todo",
    });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("Task created");
    qc.invalidateQueries({ queryKey: ["growth"] });
    setProposal(msgIndex, p.id, "created");
  }

  function setProposal(msgIndex: number, id: string, state: ProposalState["state"]) {
    setMessages((prev) =>
      prev.map((m, i) =>
        i === msgIndex && m.proposals
          ? { ...m, proposals: m.proposals.map((x) => (x.id === id ? { ...x, state } : x)) }
          : m,
      ),
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-6rem)] flex-col">
      <PageHeader
        title="AI Growth Analyst"
        description="Ask about performance, bottlenecks, targets, budget or tasks. Answers come from the live data through read-only queries; the analyst can propose tasks, and you decide whether to create them."
        actions={
          <>
            <PeriodPicker />
            <Button
              variant="ghost"
              size="sm"
              disabled={!messages.length || busy}
              onClick={() => setMessages([])}
            >
              <RotateCcw className="mr-1 h-4 w-4" /> New conversation
            </Button>
          </>
        }
      />
      <div className="flex-1 space-y-4">
        {!messages.length ? (
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Bot className="h-4 w-4 text-primary" /> Try a question
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="rounded-full border px-3 py-1.5 text-left text-xs hover:bg-secondary"
                  onClick={() => send(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <Note className="mt-4">
              Powered by Google Gemini on the server. Only aggregated campaign, budget, target and
              task data is sent: no e-mail addresses or personal records. Each answer is saved with
              the data it used for audit.
            </Note>
          </div>
        ) : null}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              key={i}
              className="ml-auto max-w-[85%] rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground"
            >
              {m.text}
            </div>
          ) : (
            <div
              key={i}
              className={`max-w-[95%] rounded-lg border px-4 py-3 ${m.error ? "border-destructive/30 bg-destructive/5 text-destructive" : "bg-card"}`}
            >
              {m.error ? <p className="text-sm">{m.text}</p> : <Markdown text={m.text} />}
              {m.proposals?.length ? (
                <div className="mt-3 grid gap-2">
                  {m.proposals.map((p) => (
                    <div key={p.id} className="rounded-md border bg-secondary/40 p-3 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                            Proposed task · {p.priority} priority
                          </p>
                          <p className="font-medium">{p.title}</p>
                        </div>
                        {p.state === "pending" ? (
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              disabled={!canCreateTasks}
                              onClick={() => createTask(i, p)}
                            >
                              <Check className="mr-1 h-4 w-4" /> Create task
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setProposal(i, p.id, "dismissed")}
                            >
                              <X className="mr-1 h-4 w-4" /> Dismiss
                            </Button>
                          </div>
                        ) : p.state === "created" ? (
                          <Link
                            to="/growth/tasks"
                            className="text-xs font-medium text-good hover:underline"
                          >
                            Created · view tasks →
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">Dismissed</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs">{p.description}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {p.campaign_name ? `Campaign: ${p.campaign_name} · ` : ""}
                        {p.due_date ? `Due ${shortDate(p.due_date)} · ` : ""}
                        Why: {p.rationale}
                      </p>
                      {!canCreateTasks && p.state === "pending" ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Your role cannot create tasks.
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
              {m.toolCalls?.length ? (
                <details className="mt-3 text-xs text-muted-foreground">
                  <summary className="flex cursor-pointer items-center gap-1">
                    <Database className="h-3.5 w-3.5" /> Data used ({m.toolCalls.length}{" "}
                    {m.toolCalls.length === 1 ? "query" : "queries"}
                    {m.period
                      ? `, dashboard period ${shortDate(m.period.from)} – ${shortDate(m.period.to)}`
                      : ""}
                    )
                  </summary>
                  <ul className="mt-2 grid gap-1 pl-5">
                    {m.toolCalls.map((t, j) => (
                      <li key={j} className="list-disc">
                        {TOOL_LABELS[t.name] ?? t.name}
                        {t.args && t.args !== "{}" ? (
                          <span className="font-mono"> {t.args}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          ),
        )}
        {busy ? (
          <div className="w-fit rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
            Analysing the data…
          </div>
        ) : null}
        <div ref={bottom} />
      </div>
      <form
        className="sticky bottom-0 mt-4 flex items-end gap-2 border-t bg-background py-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <Textarea
          aria-label="Ask the analyst"
          rows={2}
          maxLength={2000}
          className="min-h-[44px] flex-1 resize-none bg-card"
          placeholder="Ask a question about the campaign data…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
        />
        <Button type="submit" disabled={busy || !input.trim()} aria-label="Send">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
