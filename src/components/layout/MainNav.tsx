"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { tabClass } from "@/components/ui/tab";

const ITEMS = [
  { href: "/", label: "News" },
  { href: "/blindspot", label: "Blindspots" },
  { href: "/sources", label: "Sources" },
  { href: "/verify", label: "Fact-check" },
  { href: "/following", label: "Following" },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-6 sm:gap-8">
        {ITEMS.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={tabClass(active)}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
