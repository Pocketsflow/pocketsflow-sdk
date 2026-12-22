import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-5">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-sm grow pt-[12vh] pb-20">{children}</main>
    </div>
  );
}
