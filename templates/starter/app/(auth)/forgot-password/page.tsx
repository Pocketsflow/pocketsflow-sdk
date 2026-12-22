import type { Metadata } from "next";
import { ForgotPassword } from "@/components/password-forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function Page() {
  return <ForgotPassword />;
}
