import { describe, expect, it } from "vite-plus/test";
import { outletForHost } from "./outletFromUrl";

describe("outletForHost", () => {
  it("matches domains, subdomains and aliases", () => {
    expect(outletForHost("https://www.thehindu.com/news/a.ece")?.id).toBe("the-hindu");
    expect(outletForHost("https://timesofindia.indiatimes.com/x")?.id).toBe("toi");
    expect(outletForHost("https://economictimes.indiatimes.com/x")?.id).toBe("economic-times");
    expect(outletForHost("news.bbc.co.uk")?.id).toBe("bbc-news");
  });

  it("does not match look-alikes or bare suffixes", () => {
    for (const host of ["notthehindu.com", "thehindu.com.evil.example", "com", "co.uk", ""]) {
      expect(outletForHost(host), host).toBeNull();
    }
  });
});
