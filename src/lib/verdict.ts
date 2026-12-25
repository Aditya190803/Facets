const VERDICTS: Record<string, { label: string; className: string }> = {
  true: { label: "Supported", className: "text-truth" },
  false: { label: "Contradicted", className: "text-falsehood" },
  "partially-true": { label: "Partly supported", className: "text-uncertain" },
  unverified: { label: "Not enough evidence", className: "text-muted-foreground" },
};

export const verdictOf = (veracity: string) => VERDICTS[veracity] ?? VERDICTS.unverified;
