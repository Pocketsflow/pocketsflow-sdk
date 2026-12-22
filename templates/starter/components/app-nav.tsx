"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

const LINKS = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/billing", label: "Billing", icon: "billing" },
  { href: "/account", label: "Account", icon: "account" },
] as const;

export function AppNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 text-sm font-medium lg:flex-col">
      {LINKS.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className="flex h-9 items-center gap-2.5 rounded-lg px-3 text-quiet hover:text-text aria-[current]:bg-line/60 aria-[current]:text-text"
        >
          <Icon name={icon} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
