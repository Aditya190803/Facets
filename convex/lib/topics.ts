/** Keyword topic tagging for headlines. Order is display order. */
export const TOPICS = [
  { id: "politics", label: "Politics" },
  { id: "world", label: "World" },
  { id: "business", label: "Business" },
  { id: "technology", label: "Technology" },
  { id: "science", label: "Science & climate" },
  { id: "health", label: "Health" },
  { id: "sports", label: "Sports" },
  { id: "culture", label: "Culture" },
] as const;

export type TopicId = (typeof TOPICS)[number]["id"];

const RULES: Record<TopicId, RegExp> = {
  politics:
    /\b(elections?|votes?|voters?|ballots?|president|prime minister|minister|parliament|congress|senat(?:e|ors?)|governor|mps?|bjp|labour|tor(?:y|ies)|republicans?|democrats?|gop|cabinet|legislat\w+|supreme court|white house|lok sabha|rajya sabha|assembly|impeach\w*|campaign|trump|modi|starmer|policy|polls?|chief minister|lawmakers?)\b/i,
  world:
    /\b(wars?|ceasefire|troops|missiles?|drones?|ukrain\w+|russia\w*|gaza|israel\w*|iran\w*|china|chinese|nato|united nations|un|sanctions|refugees?|embassy|diplomat\w*|taiwan\w*|syria\w*|pakistan\w*|north korea\w*|hostages?|airstrikes?|coup)\b/i,
  business:
    /\b(econom\w+|inflation|stocks?|markets?|shares?|banks?|interest rates?|tariffs?|trade|earnings|profits?|ipo|startups?|jobs report|unemployment|gdp|rbi|federal reserve|fed|sensex|nifty|rupee|oil prices?|ceo|merger|layoffs?|billion|bitcoin|crypto\w*)\b/i,
  technology:
    /\b(ai|artificial intelligence|openai|chatgpt|anthropic|google|apple|microsoft|meta|amazon|nvidia|smartphones?|iphone|android|software|cyber\w*|hack(?:ed|ers?|ing)|data breach|chips?|semiconductors?|robots?|social media|tiktok|apps)\b/i,
  science:
    /\b(climate|emissions|scientists?|researchers|nasa|isro|spacex|space|asteroid|planet|telescope|species|fossils?|earthquakes?|hurricanes?|cyclones?|wildfires?|floods?|heatwave|glaciers?|carbon|renewable|physics)\b/i,
  health:
    /\b(health|hospitals?|doctors?|vaccines?|virus|covid\S*|cancer|disease|outbreak|measles|medicaid|medicare|nhs|drugs?|mental health|obesity|surgery|patients?|fda|abortion)\b/i,
  sports:
    /\b(cricket|football|soccer|nba|nfl|mlb|nhl|ipl|olympics?|world cup|premier league|tennis|wimbledon|grand slam|f1|formula 1|championship|playoffs?|quarterback|striker|wickets?|t20|odi|test match|coach|super bowl)\b/i,
  culture:
    /\b(films?|movies?|actors?|actress|singer|album|oscars?|grammys?|netflix|celebrit\w+|bollywood|hollywood|music|concert|festival|novel|author|museum|box office|tv show|royal family)\b/i,
};

/** Topics matched by at least a third of the headlines (minimum one), at most three. */
export function topicsForTitles(titles: string[]): TopicId[] {
  if (!titles.length) return [];
  const need = Math.max(1, Math.ceil(titles.length / 3));
  return TOPICS.map(({ id }) => ({ id, hits: titles.filter((t) => RULES[id].test(t)).length }))
    .filter((t) => t.hits >= need)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map((t) => t.id);
}

/** Whole-word, case-insensitive phrase match, so "us" does not match "business". */
export function mentionsPhrase(text: string, phrase: string): boolean {
  const norm = (s: string) =>
    ` ${s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()} `;
  const needle = norm(phrase);
  return needle.trim().length > 0 && norm(text).includes(needle);
}
