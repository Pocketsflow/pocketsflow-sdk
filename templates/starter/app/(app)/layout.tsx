import { AppNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";
import { SignOut } from "@/components/sign-out";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      <header className="flex h-16 items-center justify-between gap-4 border-b">
        <div className="flex items-center gap-4 sm:gap-8">
          <Logo href="/dashboard" />
          <AppNav />
        </div>
        <SignOut />
      </header>
      <main className="py-10">{children}</main>
    </div>
  );
}
