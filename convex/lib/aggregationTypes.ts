/** Shared DTO shapes (aligned with @facets/shared). */

export type BiasLabel =
  | "far-left"
  | "left"
  | "center-left"
  | "center"
  | "center-right"
  | "right"
  | "far-right"
  | "unknown";

export type FactualityTier = "very-high" | "high" | "mixed" | "low" | "very-low" | "unknown";

export interface OutletDto {
  id: string;
  name: string;
  domain: string;
  biasLabel: BiasLabel;
  factuality: FactualityTier;
  ownershipCategory?: string | null;
}

export interface ArticleDto {
  id: string;
  outletId: string;
  title: string;
  summary: string | null;
  url: string;
  publishedAt: string | null;
  fetchedAt: string;
  outlet?: OutletDto;
}

export interface BlindspotDto {
  message: string;
  storyHeavySide: "left" | "right" | "balanced";
}

export interface StoryDto {
  id: string;
  canonicalTitle: string;
  slug: string;
  lastUpdatedAt: string;
  sourceCount: number;
  biasSpread: Partial<Record<BiasLabel, number>>;
  articles: ArticleDto[];
  blindspot?: BlindspotDto | null;
  blindspotSide?: "left" | "right" | null;
  blindspotReason?: string | null;
  biasCompareSummary?: string | null;
}
