"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Outcome = { error: { message?: string } | null };

/** A form that says "Saved" or what went wrong, under its fields. */
function Form({ children, save, clear }: { children: ReactNode; save: (form: FormData) => Promise<Outcome>; clear?: boolean }) {
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>();
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setSaid(undefined);
    const { error } = await save(new FormData(form));
    setBusy(false);
    if (error) return setSaid({ text: error.message ?? "That didn't work. Try again.", bad: true });
    setSaid({ text: "Saved." });
    if (clear) form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid max-w-md gap-4">
      {children}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="button">
          {busy ? "Saving…" : "Save"}
        </button>
        <p aria-live="polite" className={`text-sm ${said?.bad ? "text-bad" : "text-good"}`}>
          {said?.text}
        </p>
      </div>
    </form>
  );
}

export function ChangeName({ name }: { name: string }) {
  return (
    <Form save={(form) => authClient.updateUser({ name: String(form.get("name")) })}>
      <label className="grid gap-1.5 text-sm font-medium">
        Name
        <input name="name" required defaultValue={name} autoComplete="name" className="field font-normal" />
      </label>
    </Form>
  );
}

export function ChangePassword() {
  return (
    <Form
      clear
      save={(form) =>
        authClient.changePassword({
          currentPassword: String(form.get("current")),
          newPassword: String(form.get("new")),
          revokeOtherSessions: true,
        })
      }
    >
      <label className="grid gap-1.5 text-sm font-medium">
        Current password
        <input name="current" type="password" required autoComplete="current-password" className="field font-normal" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        New password
        <input name="new" type="password" required minLength={8} autoComplete="new-password" className="field font-normal" />
      </label>
    </Form>
  );
}
