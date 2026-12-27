"use client";

import { useState } from "react";
import { FollowButton } from "@/components/account/FollowButton";
import { BiasDot } from "@/components/story/BiasBar";
import { BIAS_ORDER, biasLabel, countryLabel, factualityLabel, ownershipLabel } from "@/lib/bias";
import { unwrap } from "@/lib/actionResult";
import { setFollowingAction } from "@/lib/actions";
import { plural } from "@/lib/format";
import type { Outlet } from "@/lib/types";

/** `followedIds` is empty for signed-out readers. */
export function OutletDirectory({
  outlets,
  followedIds,
}: {
  outlets: Outlet[];
  followedIds: string[];
}) {
  const [q, setQ] = useState("");
  const [bias, setBias] = useState("");
  const [country, setCountry] = useState("");
  const [followed, setFollowed] = useState(() => new Set(followedIds));

  async function follow(id: string, following: boolean) {
    const show = (on: boolean) =>
      setFollowed((now) => new Set(on ? [...now, id] : [...now].filter((x) => x !== id)));
    show(following);
    try {
      await unwrap(setFollowingAction(id, following));
    } catch (e) {
      show(!following);
      throw e;
    }
  }

  const countries = [...new Set(outlets.flatMap((o) => (o.country ? [o.country] : [])))].sort();
  const needle = q.trim().toLowerCase();
  const shown = outlets.filter(
    (o) =>
      (!needle || `${o.name} ${o.domain}`.toLowerCase().includes(needle)) &&
      (!bias || o.biasLabel === bias) &&
      (!country || o.country === country),
  );

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-3">
        <input
          type="search"
          className="field"
          aria-label="Find an outlet"
          placeholder="Find an outlet"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="field"
          aria-label="Bias rating"
          value={bias}
          onChange={(e) => setBias(e.target.value)}
        >
          <option value="">All ratings</option>
          {BIAS_ORDER.map((b) => (
            <option key={b} value={b}>
              {biasLabel(b)}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
        >
          <option value="">All countries</option>
          {countries.map((c) => (
            <option key={c} value={c}>
              {countryLabel(c)}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {plural(shown.length, "outlet")}
      </p>
      <ul className="mt-2 divide-y border-y">
        {shown.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold leading-tight">
                <a
                  href={`https://${o.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline-offset-4 hover:underline"
                >
                  {o.name}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </h2>
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <BiasDot label={o.biasLabel} />
                <span>Factuality: {factualityLabel(o.factuality).toLowerCase()}</span>
                <span>{ownershipLabel(o.ownership)}</span>
                <span>{countryLabel(o.country)}</span>
              </p>
            </div>
            <FollowButton
              name={o.name}
              following={followed.has(o.id)}
              onChange={(next) => follow(o.id, next)}
            />
          </li>
        ))}
      </ul>
      {!shown.length && <p className="py-8 text-muted-foreground">No outlets match.</p>}
    </div>
  );
}
