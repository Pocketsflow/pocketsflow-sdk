"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Home" },
  { href: "/billing", label: "Billing" },
];

export function AppNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-4 text-sm">
      {LINKS.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="text-quiet hover:text-text aria-[current]:text-text">
          {label}
        </Link>
      ))}
    </nav>
  );
}
