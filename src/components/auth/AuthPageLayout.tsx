import type { ReactNode } from "react";
import Link from "next/link";

type AuthPageLayoutProps = {
  mode: "sign-in" | "sign-up";
  children: ReactNode;
};

export function AuthPageLayout({ mode, children }: AuthPageLayoutProps) {
  return (
    <div className="mx-auto flex w-full max-w-[28rem] flex-col items-center px-4 pb-24 pt-10">
      {children}
      <p className="mt-6 max-w-sm text-center text-xs leading-relaxed text-muted-foreground">
        {mode === "sign-up" ? "By creating an account" : "By signing in"}, you agree to our{" "}
        <Link href="/legal" className="link">
          terms and privacy policy
        </Link>
        .
      </p>
    </div>
  );
}
