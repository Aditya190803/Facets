"use client";

import { useEffect } from "react";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <Page narrow title="This page did not load">
      <p className="mb-6">Something went wrong on our side. Trying again often fixes it.</p>
      <Button onClick={reset}>Try again</Button>
    </Page>
  );
}
