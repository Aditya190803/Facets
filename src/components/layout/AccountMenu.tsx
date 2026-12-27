"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, UserButton } from "@clerk/nextjs";
import { Bell, History, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Window event sent after alerts are marked read, so the bell can catch up. */
export const ALERTS_READ = "facets:alerts-read";

function AlertsLink() {
  const [unread, setUnread] = useState(0);
  // Checked on load and around visits to the alerts page, not on every navigation.
  const onAlertsPage = usePathname() === "/following";
  useEffect(() => {
    const aborter = new AbortController();
    const check = async () => {
      try {
        const res = await fetch("/api/alerts/unread", { signal: aborter.signal });
        if (res.ok) setUnread(((await res.json()) as { unread: number }).unread);
      } catch {
        // The bell just shows no dot.
      }
    };
    void check();
    window.addEventListener(ALERTS_READ, check);
    return () => {
      aborter.abort();
      window.removeEventListener(ALERTS_READ, check);
    };
  }, [onAlertsPage]);

  return (
    <Button variant="ghost" size="icon" asChild>
      <Link href="/following#alerts" aria-label={unread ? `Alerts, ${unread} unread` : "Alerts"}>
        <span className="relative">
          <Bell aria-hidden />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-background bg-primary" />
          )}
        </span>
      </Link>
    </Button>
  );
}

export function AccountMenu() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <Skeleton className="size-8 shrink-0 rounded-full" />;
  if (!isSignedIn) {
    return (
      <Button size="sm" variant="outline" asChild>
        <Link href="/sign-in">Sign in</Link>
      </Button>
    );
  }
  return (
    <div className="flex shrink-0 items-center gap-1">
      <AlertsLink />
      <UserButton>
        <UserButton.MenuItems>
          <UserButton.Link
            label="My fact-checks"
            href="/history"
            labelIcon={<History className="size-4" />}
          />
          <UserButton.Link
            label="Facets settings"
            href="/settings"
            labelIcon={<Settings className="size-4" />}
          />
        </UserButton.MenuItems>
      </UserButton>
    </div>
  );
}
