import Link from "next/link";
import Logo from "@/components/Logo";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { MainNav } from "@/components/layout/MainNav";
import { SearchIcon } from "@/components/ui/icons";

export function SiteHeader() {
  return (
    <header className="relative z-10">
      <div className="mx-auto flex max-w-site flex-wrap items-center gap-x-4 px-4 pt-3 sm:px-6 lg:h-20 lg:flex-nowrap lg:gap-x-10 lg:px-12 lg:pt-0">
        <Link href="/" aria-label="Facets home" className="rounded-sm">
          <Logo />
        </Link>
        <div className="order-last w-full pt-1 lg:order-none lg:w-auto lg:pt-0">
          <MainNav />
        </div>
        <form action="/" role="search" className="relative ml-auto min-w-0 max-w-60 flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-3 text-muted-foreground" />
          <input
            type="search"
            name="q"
            aria-label="Search stories"
            placeholder="Search"
            maxLength={200}
            className="field pl-9"
          />
        </form>
        <AccountMenu />
      </div>
    </header>
  );
}
