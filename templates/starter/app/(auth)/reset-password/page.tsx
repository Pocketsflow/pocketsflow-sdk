import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetPassword } from "@/components/password-forms";

export const metadata: Metadata = { title: "New password" };

export default async function Page({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  if (typeof token !== "string") redirect("/forgot-password");
  return <ResetPassword token={token} />;
}
