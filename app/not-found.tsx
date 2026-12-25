import Link from "next/link";
import { Page } from "@/components/layout/Page";

export default function NotFound() {
  return (
    <Page narrow title="Page not found">
      <p>
        The link may be old, or the story may have expired. Stories are kept for about two months.
      </p>
      <p className="mt-4">
        <Link href="/" className="link">
          See today&apos;s stories
        </Link>
      </p>
    </Page>
  );
}
