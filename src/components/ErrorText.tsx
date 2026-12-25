export function ErrorText({ children }: { children: string | null }) {
  return (
    <p role="alert" className="text-sm text-destructive empty:hidden">
      {children}
    </p>
  );
}
