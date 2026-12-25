"use client";

import Link from "next/link";
import { useAuth, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { Bell, History, Settings } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

function AlertsLink() {
  const { isAuthenticated } = useConvexAuth();
  const data = useQuery(api.alerts.listMine, isAuthenticated ? {} : "skip");
  const unread = data?.unread ?? 0;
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
