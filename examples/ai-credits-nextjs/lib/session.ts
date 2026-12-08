import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";

/**
 * Demo "auth": every browser gets its own user id in a cookie.
 * Replace this with your real auth (Clerk, Auth.js, Supabase, ...).
 * The only thing Pocketsflow needs is a stable user id string.
 */
export async function currentUser(): Promise<{ id: string; email?: string }> {
  const jar = await cookies();
  let id = jar.get("demo_user")?.value;
  if (!id) {
    id = `user_${randomUUID()}`;
    jar.set("demo_user", id, { httpOnly: true, sameSite: "lax", path: "/" });
  }
  return { id };
}

export async function peekUserId(): Promise<string | undefined> {
  return (await cookies()).get("demo_user")?.value;
}
