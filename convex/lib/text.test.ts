import { describe, expect, it } from "vite-plus/test";
import {
  canonicalArticleUrl,
  escapeHtml,
  normalizeDomain,
  safeHttpUrl,
  toPlainText,
  truncate,
} from "./text";

describe("text", () => {
  it("allows only http(s) URLs without credentials", () => {
    expect(safeHttpUrl(" https://a.com/x ")).toBe("https://a.com/x");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://u:p@a.com", "x", null]) {
      expect(safeHttpUrl(bad), String(bad)).toBeNull();
    }
  });

  it("drops tracking parameters but keeps meaningful ones", () => {
    expect(canonicalArticleUrl("https://a.com/x?id=3&utm_source=rss&at_medium=RSS#top")).toBe(
      "https://a.com/x?id=3",
    );
  });

  it("reduces double-escaped markup to text", () => {
    expect(toPlainText("&lt;p&gt;Tom &amp;amp; Jerry&#8217;s&lt;/p&gt;<img src=x>")).toBe(
      "Tom & Jerry’s",
    );
  });

  it("truncates on a word boundary", () => {
    expect(truncate("one two three four", 12)).toBe("one two…");
    expect(truncate("short", 12)).toBe("short");
  });

  it("normalises domains and escapes HTML", () => {
    expect(normalizeDomain("https://www.BBC.co.uk:443/news?x")).toBe("bbc.co.uk");
    expect(escapeHtml(`<a href="x">'&`)).toBe("&#60;a href=&#34;x&#34;&#62;&#39;&#38;");
  });
});
