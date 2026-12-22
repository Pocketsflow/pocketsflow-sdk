"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

const LABEL = { google: "Google", github: "GitHub" };

export function AuthForm({ kind, next, social }: { kind: "sign-in" | "sign-up"; next: string; social: Array<"google" | "github"> }) {
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const signUp = kind === "sign-up";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setProblem("");
    const { error } = signUp
      ? await authClient.signUp.email({ email, password, name: String(form.get("name")) })
      : await authClient.signIn.email({ email, password });
    if (error) {
      setBusy(false);
      setProblem(error.message ?? "That didn't work. Check your email and password.");
      return;
    }
    // A full page load: `next` can be the checkout, which leaves this site.
    window.location.assign(next);
  }

  const other = `${signUp ? "/sign-in" : "/sign-up"}?next=${encodeURIComponent(next)}`;
  return (
    <>
      <h1 className="text-2xl font-semibold">{signUp ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-quiet">
        {signUp ? "Already have one?" : "New here?"}{" "}
        <Link href={other} className="font-medium text-text underline underline-offset-4">
          {signUp ? "Sign in" : "Create an account"}
        </Link>
      </p>

      {social.length > 0 && (
        <div className="mt-8 grid gap-2">
          {social.map((provider) => (
            <button key={provider} type="button" className="button-quiet" onClick={() => authClient.signIn.social({ provider, callbackURL: next })}>
              Continue with {LABEL[provider]}
            </button>
          ))}
          <p className="mt-4 text-center text-xs text-quiet">or with your email</p>
        </div>
      )}

      <form onSubmit={submit} className={`${social.length ? "mt-4" : "mt-8"} grid gap-4`}>
        {signUp && (
          <label className="grid gap-1.5 text-sm font-medium">
            Name
            <input name="name" required autoComplete="name" className="field font-normal" />
          </label>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className="field font-normal" />
        </label>
        <div className="grid gap-1.5 text-sm font-medium">
          <div className="flex justify-between">
            <label htmlFor="password">Password</label>
            {!signUp && (
              <Link href="/forgot-password" className="font-normal text-quiet hover:text-text">
                Forgot it?
              </Link>
            )}
          </div>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={signUp ? "new-password" : "current-password"}
            className="field font-normal"
          />
          {signUp && <p className="font-normal text-quiet">At least 8 characters.</p>}
        </div>
        {problem && (
          <p role="alert" className="text-sm text-bad">
            {problem}
          </p>
        )}
        <button type="submit" disabled={busy} className="button">
          {busy ? "One moment…" : signUp ? "Create account" : "Sign in"}
        </button>
      </form>
    </>
  );
}
