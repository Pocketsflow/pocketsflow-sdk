"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setBusy(true);
    setProblem("");
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setBusy(false);
    if (error) setProblem(error.message ?? "That didn't work. Try again in a minute.");
    else setSent(true);
  }

  if (sent) {
    return (
      <>
        <h1 className="text-2xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-quiet">If there is an account with that address, a link to pick a new password is on its way.</p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-semibold">Forgot your password?</h1>
      <p className="mt-2 text-sm text-quiet">We'll email you a link to pick a new one.</p>
      <form onSubmit={submit} className="mt-8 grid gap-4">
        <label className="grid gap-1.5 text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className="field font-normal" />
        </label>
        {problem && (
          <p role="alert" className="text-sm text-bad">
            {problem}
          </p>
        )}
        <button type="submit" disabled={busy} className="button">
          Send the link
        </button>
        <Link href="/sign-in" className="text-center text-sm text-quiet hover:text-text">
          Back to sign in
        </Link>
      </form>
    </>
  );
}

export function ResetPassword({ token }: { token: string }) {
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const newPassword = String(new FormData(event.currentTarget).get("password"));
    setBusy(true);
    setProblem("");
    const { error } = await authClient.resetPassword({ newPassword, token });
    if (!error) return window.location.assign("/sign-in");
    setBusy(false);
    setProblem(error.message ?? "This link no longer works. Ask for a new one.");
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">Pick a new password</h1>
      <form onSubmit={submit} className="mt-8 grid gap-4">
        <label className="grid gap-1.5 text-sm font-medium">
          New password
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className="field font-normal" />
        </label>
        {problem && (
          <p role="alert" className="text-sm text-bad">
            {problem}{" "}
            <Link href="/forgot-password" className="underline underline-offset-4">
              Send a new link
            </Link>
          </p>
        )}
        <button type="submit" disabled={busy} className="button">
          Save it
        </button>
      </form>
    </>
  );
}
