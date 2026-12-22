import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

export async function currentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user;
}

/** For pages: sends signed-out visitors to sign in, then back to `next`. */
export async function requireUser(next: string) {
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return user;
}

/** Only paths of this app, so a link can't send people to another site after they sign in. */
export const safeNext = (next: unknown): string =>
  typeof next === "string" && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
