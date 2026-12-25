import Link from "next/link";
import { Search } from "lucide-react";
import Logo from "@/components/Logo";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { MainNav } from "@/components/layout/MainNav";

export function SiteHeader() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center gap-4">
          <Link href="/" aria-label="Facets home" className="rounded-md">
            <Logo size="sm" />
          </Link>
          <form action="/" role="search" className="relative ml-auto w-full max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              name="q"
              aria-label="Search stories"
              placeholder="Search stories"
              maxLength={200}
              className="field pl-9"
            />
          </form>
          <AccountMenu />
        </div>
        <MainNav />
      </div>
    </header>
  );
}
