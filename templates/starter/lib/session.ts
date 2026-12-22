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
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/dashboard";
  // Read it the way a browser does: "/<tab>/site.com" and "/\\site.com" are other sites.
  const here = "http://app.invalid";
  const url = URL.canParse(next, here) ? new URL(next, here) : undefined;
  if (url?.origin !== here || url.pathname.startsWith("//")) return "/dashboard";
  return url.pathname + url.search + url.hash;
}
