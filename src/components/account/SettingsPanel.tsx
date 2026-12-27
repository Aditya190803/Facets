"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { ErrorText } from "@/components/ErrorText";
import { Button } from "@/components/ui/button";
import { unwrap } from "@/lib/actionResult";
import { deleteMyDataAction, setSubscriptionAction, submitDisputeAction } from "@/lib/actions";
import { BIAS_ORDER, biasLabel } from "@/lib/bias";
import { clearReadingLog } from "@/lib/readingLog";
import { useTask } from "@/lib/useTask";
import type { Outlet } from "@/lib/types";

export type Subscription = { enabled: boolean; email: string | null; available: boolean };
export type Dispute = {
  id: number;
  outletName: string;
  proposedBias: string | null;
  status: string;
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t py-8">
      <h2 id={`${id}-title`} className="font-display text-2xl font-semibold">
        {title}
      </h2>
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}

function Newsletter({ sub }: { sub: Subscription }) {
  const { busy, error, run } = useTask();
  return (
    <Section id="newsletter" title="Weekly blindspots email">
      {!sub.available ? (
        <p className="text-muted-foreground">Email is not set up on this server.</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            {sub.enabled
              ? `Sent to ${sub.email} once a week.`
              : "The week's most lopsided stories, once a week."}
          </p>
          <Button
            variant={sub.enabled ? "outline" : "default"}
            disabled={busy}
            onClick={() => run(() => unwrap(setSubscriptionAction(!sub.enabled)))}
          >
            {sub.enabled ? "Unsubscribe" : "Subscribe"}
          </Button>
          <ErrorText>{error}</ErrorText>
        </>
      )}
    </Section>
  );
}

function Disputes({ outlets, mine }: { outlets: Outlet[]; mine: Dispute[] }) {
  const { busy, error, run } = useTask();
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    setSent(false);
    const ok = await run(async () => {
      await unwrap(
        submitDisputeAction({
          outletDomain: text("outlet"),
          proposedBias: text("bias") || undefined,
          note: text("note"),
        }),
      );
      return true;
    });
    if (ok) {
      form.reset();
      setSent(true);
    }
  }

  return (
    <Section id="dispute" title="Challenge a rating">
      <p className="text-muted-foreground">
        Think we rated an outlet wrong? Tell us why and link to examples. A maintainer reviews every
        suggestion.
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            Outlet
            <select name="outlet" required defaultValue="" className="field font-normal">
              <option value="" disabled>
                Choose an outlet
              </option>
              {outlets.map((o) => (
                <option key={o.id} value={o.domain}>
                  {o.name} ({biasLabel(o.biasLabel).toLowerCase()})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Suggested rating
            <select name="bias" defaultValue="" className="field font-normal">
              <option value="">No specific rating</option>
              {BIAS_ORDER.map((b) => (
                <option key={b} value={b}>
                  {biasLabel(b)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block space-y-1.5 text-sm font-medium">
          Reason
          <textarea
            name="note"
            required
            minLength={20}
            maxLength={2000}
            className="field h-28 py-2 font-normal"
          />
        </label>
        <Button type="submit" disabled={busy}>
          Send suggestion
        </Button>
        <ErrorText>{error}</ErrorText>
        <p role="status" className="text-sm text-truth empty:hidden">
          {sent && "Sent. Thank you."}
        </p>
      </form>
      {mine.length > 0 && (
        <ul className="divide-y border-y text-sm">
          {mine.map((d) => (
            <li key={d.id} className="flex justify-between gap-4 py-2">
              <span>
                {d.outletName}
                {d.proposedBias && `: ${biasLabel(d.proposedBias).toLowerCase()}`}
              </span>
              <span className="text-muted-foreground">
                {d.status === "open" ? "Waiting for review" : d.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function DeleteData() {
  const { busy, error, run } = useTask();
  const [done, setDone] = useState(false);
  return (
    <Section id="delete" title="Delete my data">
      <p className="text-muted-foreground">
        Removes your follows, topics, alerts, fact-checks, rating suggestions, email subscription
        and reading history. To close the account itself, open your profile picture menu and choose
        Manage account.
      </p>
      <Button
        variant="destructive"
        disabled={busy}
        onClick={async () => {
          if (!confirm("Delete everything Facets stores about you? This cannot be undone.")) return;
          const ok = await run(async () => {
            await unwrap(deleteMyDataAction());
            return true;
          });
          if (ok) {
            clearReadingLog();
            setDone(true);
          }
        }}
      >
        {busy ? "Deleting…" : "Delete my data"}
      </Button>
      <ErrorText>{error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {done && "Your data has been deleted."}
      </p>
    </Section>
  );
}

export function SettingsPanel(props: {
  outlets: Outlet[];
  subscription: Subscription;
  disputes: Dispute[];
}) {
  return (
    <>
      <Newsletter sub={props.subscription} />
      <Disputes outlets={props.outlets} mine={props.disputes} />
      <DeleteData />
    </>
  );
}
