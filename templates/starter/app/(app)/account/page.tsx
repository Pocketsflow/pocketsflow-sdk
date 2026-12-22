import type { Metadata } from "next";
import { headers } from "next/headers";
import { ChangeName, ChangePassword } from "@/components/account-forms";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function Account() {
  const user = await requireUser("/account");
  const accounts = await auth.api.listUserAccounts({ headers: await headers() });
  // People who only ever used Google or GitHub have no password here.
  const password = accounts.some((account) => account.providerId === "credential");
  return (
    <>
      <h1 className="flex min-h-10 items-center text-2xl font-semibold">Account</h1>
      <div className="mt-6 divide-y rounded-xl border">
        <section className="grid gap-6 p-6 md:grid-cols-[260px_minmax(0,1fr)]">
          <div>
            <h2 className="font-medium">You</h2>
            <p className="mt-1 text-sm break-words text-quiet">{user.email}</p>
          </div>
          <ChangeName name={user.name} />
        </section>
        {password && (
          <section className="grid gap-6 p-6 md:grid-cols-[260px_minmax(0,1fr)]">
            <div>
              <h2 className="font-medium">Password</h2>
              <p className="mt-1 text-sm text-quiet">Changing it signs you out everywhere else.</p>
            </div>
            <ChangePassword />
          </section>
        )}
      </div>
    </>
  );
}
