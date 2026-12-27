import Link from "next/link";
import { FACETS } from "@/lib/brand";
import { ThemeSelect } from "@/components/layout/ThemeSelect";

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/methodology", label: "Methodology" },
  { href: "/legal", label: "Privacy & terms" },
  { href: FACETS.repo, label: "Source code" },
];

export function SiteFooter() {
  return (
    <footer className="relative border-t">
      <div className="mx-auto flex max-w-site flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-12">
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-muted-foreground hover:text-foreground">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <ThemeSelect />
      </div>
    </footer>
  );
}
