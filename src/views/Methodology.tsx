import { Link } from "react-router-dom";
import Header from "@/components/Header";

const Methodology = () => (
  <div className="min-h-screen flex flex-col">
    <Header />
    <main className="container max-w-2xl py-8 prose prose-neutral dark:prose-invert">
      <h1>Bias &amp; coverage methodology</h1>
      <p>
        Facets shows <strong>how different outlets cover the same story</strong>, not whether a
        story is true. Fact-checking is a separate step (AI verify).
      </p>
      <h2>Outlet labels</h2>
      <p>
        Each publisher has a <strong>7-point</strong> <code>biasLabel</code> (far-left → far-right)
        and a<code>factuality</code> tier. Labels are hand-curated in{" "}
        <code>convex/seedData.ts</code> and can be bulk-updated from{" "}
        <code>convex/data/outletRatings.ts</code> via <code>seed:importRatings</code>. They are
        aligned with public methodologies (e.g. AllSides, MBFC) but are <em>not</em> a live licensed
        import. Ingestion: RSS seed + Exa widen — see <code>docs/FEED_PIPELINE.md</code>.
      </p>
      <h2>Coverage bar</h2>
      <p>
        For each story cluster, we count how many linked articles belong to each bias bucket and
        show that distribution as a bar. More sources on one side means heavier coverage from that
        perspective—not a verdict on accuracy.
      </p>
      <h2>Story matching</h2>
      <p>
        New RSS items are grouped when headlines are similar (token overlap) and published within
        the same day. This is a simple heuristic; false splits and false merges can occur.
      </p>
      <h2>Ownership</h2>
      <p>
        Outlets may include an <code>ownershipCategory</code> (independent, media conglomerate,
        government, etc.) for filter and transparency — Ground-style, hand-seeded in{" "}
        <code>convex/seedData.ts</code>.
      </p>
      <h2>Blindspot</h2>
      <p>
        Stories flagged when coverage skews left or right (see{" "}
        <code>convex/lib/blindspotFormula.ts</code>). Explore on{" "}
        <Link to="/blindspot">/blindspot</Link>.
      </p>
      <h2>Corrections</h2>
      <p>
        Signed-in users can submit a rating dispute from <Link to="/settings">Settings</Link>{" "}
        (domain + proposed bias + note). Disputes land in Convex for ops review — we do not claim
        infallible bias scores.
      </p>
      <h2>Alerts &amp; newsletter</h2>
      <p>
        Topic follows can create in-app alerts when a story title matches. Optional weekly blindspot
        email digests use Resend when <code>RESEND_API_KEY</code> is set on Convex; otherwise
        digests are stored only.
      </p>
      <p>
        <Link to="/feed">← Story feed</Link>
      </p>
    </main>
  </div>
);

export default Methodology;
