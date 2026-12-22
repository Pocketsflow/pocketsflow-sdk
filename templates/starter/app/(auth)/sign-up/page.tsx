import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { socialProviders } from "@/lib/auth";
import { currentUser, safeNext } from "@/lib/session";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignUp({ searchParams }: PageProps<"/sign-up">) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return <AuthForm kind="sign-up" next={next} social={socialProviders} />;
}
