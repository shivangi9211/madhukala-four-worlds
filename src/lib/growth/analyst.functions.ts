import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { runAnalyst } from "./analyst.server";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const AskInput = z.object({
  question: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(8000) }))
    .max(24),
  period: z
    .object({ from: day, to: day })
    .refine((p) => p.from <= p.to, "The period start must be before its end"),
});

/** Runs on the server as the signed-in user; the Gemini key never reaches the browser. */
export const askAnalyst = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => AskInput.parse(input))
  .handler(async ({ data, context }) =>
    runAnalyst(context.supabase as unknown as SupabaseClient, context.userId, data),
  );
