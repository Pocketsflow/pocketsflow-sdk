import Link from "next/link";
import { catalog } from "@/lib/catalog";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-brand text-sm text-on-brand">
        {[...catalog.name][0]?.toUpperCase()}
      </span>
      {catalog.name}
    </Link>
  );
}
