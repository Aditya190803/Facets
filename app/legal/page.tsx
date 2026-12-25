import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { FACETS } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy & terms",
  description: "What Facets stores, who processes it, and the terms of use.",
  alternates: { canonical: "/legal" },
};

const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

function Contact() {
  return email ? (
    <a href={`mailto:${email}`}>{email}</a>
  ) : (
    <a href={`${FACETS.repo}/issues`}>open an issue on GitHub</a>
  );
}

export default function LegalPage() {
  return (
    <Page narrow title="Privacy & terms">
      <div className="prose prose-facets max-w-none dark:prose-invert">
        <h2 id="privacy">Privacy</h2>
        <p>
          You can read Facets without an account. We use no ads and no analytics. The articles you
          open are counted in your own browser and never sent to us.
        </p>
        <p>If you sign in, we store:</p>
        <ul>
          <li>your name, email address and sign-in details, held by our sign-in provider;</li>
          <li>the outlets and topics you follow, and your alerts;</li>
          <li>your fact-checks and rating suggestions;</li>
          <li>how many AI requests you made each day, deleted after a short time; and</li>
          <li>your email address for the weekly newsletter, if you subscribe.</li>
        </ul>
        <h3>Who processes it</h3>
        <ul>
          <li>Clerk handles accounts and sign-in, and sets the cookies that keep you signed in.</li>
          <li>Convex runs our database.</li>
          <li>Vercel hosts the website.</li>
          <li>
            Exa and OpenCode Zen receive the text you submit for a fact-check, without your name or
            account. The AI provider may keep that text and use it to improve its models, so leave
            out personal details.
          </li>
          <li>Resend delivers the newsletter.</li>
        </ul>
        <h3>Shared fact-checks</h3>
        <p>
          Each fact-check has a hard-to-guess link. Anyone who has the link can read the claim and
          the result, but not who asked. Deleting the fact-check stops the link working.
        </p>
        <h3>Deleting your data</h3>
        <p>
          <Link href="/settings#delete">Settings</Link> has a button that deletes what Facets stores
          about you. You can close your account from the profile picture menu.
        </p>

        <h2 id="terms">Terms</h2>
        <p>
          Facets is provided as is, without warranty. Ratings describe outlets in general, not the
          truth of any article. AI summaries and fact-checks can be wrong, and are not professional
          advice. Do not use automation to get around the daily limits or to overload the service.
        </p>
        <p>
          The software is available under the Apache License 2.0. If someone else runs a copy of
          Facets, they are responsible for that copy.
        </p>

        <h2 id="publishers">For publishers</h2>
        <p>
          Headlines and excerpts belong to their publishers. We take them from public feeds, keep
          excerpts to 150 characters, host no images and link every item to the original. To correct
          a rating or have an outlet removed, contact us and we will act on it.
        </p>
        <h2 id="contact">Contact</h2>
        <p>
          For privacy, copyright or anything else: <Contact />.
        </p>
      </div>
    </Page>
  );
}
