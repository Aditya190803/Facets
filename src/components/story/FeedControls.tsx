"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { tabClass } from "@/components/ui/tab";
import { TOPICS } from "@/core/topics";
import { countryLabel } from "@/lib/bias";

type Filters = { topic?: string; country?: string; sort?: string };

export function feedHref(filters: Filters): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export function FeedControls({ filters, countries }: { filters: Filters; countries: string[] }) {
  const router = useRouter();
  const topics = [{ id: undefined, label: "All" }, ...TOPICS];
  return (
    <div className="flex flex-col gap-3 border-b lg:flex-row lg:items-center lg:justify-between">
      <nav aria-label="Topics" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <ul className="flex gap-6">
          {topics.map(({ id, label }) => {
            const active = filters.topic === id;
            return (
              <li key={label}>
                <Link
                  href={feedHref({ ...filters, topic: id })}
                  aria-current={active ? "true" : undefined}
                  className={tabClass(active)}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="order-first flex gap-2 lg:order-none">
        <select
          aria-label="Outlet country"
          className="field h-9 w-auto min-w-0 flex-1 lg:flex-none"
          value={filters.country ?? ""}
          onChange={(e) =>
            router.push(feedHref({ ...filters, country: e.target.value || undefined }))
          }
        >
          <option value="">All countries</option>
          {countries.map((c) => (
            <option key={c} value={c}>
              {countryLabel(c)}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort stories"
          className="field h-9 w-auto min-w-0 flex-1 lg:flex-none"
          value={filters.sort ?? ""}
          onChange={(e) => router.push(feedHref({ ...filters, sort: e.target.value || undefined }))}
        >
          <option value="">Top stories</option>
          <option value="latest">Latest</option>
        </select>
      </div>
    </div>
  );
}
