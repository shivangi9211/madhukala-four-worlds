import { useState } from "react";
import { db } from "@/lib/growth/db";
import { errorMessage } from "@/lib/growth/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "./ui";

/** Sign-in for the team. Accounts can only be created for e-mails an admin has invited (enforced in the database). */
export function LoginScreen() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const address = email.trim().toLowerCase();
    try {
      if (mode === "signin") {
        const { error } = await db.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
      } else {
        const { data, error } = await db.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: `${window.location.origin}/growth` },
        });
        if (error) {
          if (/database error/i.test(error.message))
            throw new Error("This e-mail has not been invited. Ask an admin to invite you first.");
          throw error;
        }
        if (!data.session)
          setMessage({
            kind: "info",
            text: "Account created. Open the confirmation e-mail we sent, then sign in here.",
          });
      }
    } catch (err) {
      const text = errorMessage(err);
      setMessage({
        kind: "error",
        text: /invalid login/i.test(text) ? "Wrong e-mail or password." : text,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-lg border bg-card p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-widest text-primary">MADHUKALA</p>
        <h1 className="mt-1 text-xl font-semibold">Growth Command Center</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "signin"
            ? "Sign in with your team account."
            : "Create your account. Only invited e-mail addresses can sign up."}
        </p>
        <form className="mt-5 grid gap-4" onSubmit={submit}>
          <Field label="E-mail">
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password" hint={mode === "signup" ? "At least 8 characters." : undefined}>
            <Input
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={mode === "signup" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {message ? (
            <p
              role={message.kind === "error" ? "alert" : "status"}
              className={
                message.kind === "error"
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {message.text}
            </p>
          ) : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <button
          type="button"
          className="mt-4 text-sm text-primary underline-offset-4 hover:underline"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setMessage(null);
          }}
        >
          {mode === "signin"
            ? "Invited but no account yet? Create one"
            : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}
