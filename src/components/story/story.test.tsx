import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { mixNote } from "@/components/account/ReadingMix";
import { BiasBar } from "@/components/story/BiasBar";
import { CoverageList, type CoverageArticle } from "@/components/story/CoverageList";
import { FeedControls, feedHref } from "@/components/story/FeedControls";
import { readingLog } from "@/lib/readingLog";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const article = (id: number, name: string, biasLabel: string): CoverageArticle => ({
  id,
  title: `Headline from ${name}`,
  summary: null,
  url: `https://example.com/${name}`,
  when: "1 hr. ago",
  outlet: { id: name.toLowerCase(), name, biasLabel, factuality: "high" },
});

describe("BiasBar", () => {
  it("describes the split for screen readers", () => {
    render(<BiasBar spread={{ left: 2, center: 1, "far-right": 3 }} />);
    expect(screen.getByRole("img")).toHaveAccessibleName(
      "Coverage by rated outlets: 2 left, 1 center, 3 right",
    );
  });
  it("says so when nothing is rated", () => {
    render(<BiasBar spread={{ unknown: 2 }} />);
    expect(screen.getByText("No rated outlets yet")).toBeInTheDocument();
  });
});

describe("CoverageList", () => {
  const articles = [article(1, "Alpha", "left"), article(2, "Beta", "center-right")];

  it("filters by side, and explains an empty side", () => {
    render(<CoverageList articles={articles} />);
    fireEvent.click(screen.getByRole("button", { name: "Right 1" }));
    expect(screen.queryByText("Headline from Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("Headline from Beta")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Center 0" }));
    expect(screen.getByText(/None of the outlets we track/)).toBeInTheDocument();
  });

  it("notes opened articles in this browser", () => {
    render(<CoverageList articles={articles} />);
    fireEvent.click(screen.getByRole("link", { name: /Headline from Alpha/ }));
    expect(readingLog()).toMatchObject([{ outletId: "alpha", bias: "left" }]);
  });
});

describe("FeedControls", () => {
  it("keeps the other filters when one changes", () => {
    expect(feedHref({})).toBe("/");
    expect(feedHref({ topic: "world", country: "IN", sort: undefined })).toBe(
      "/?topic=world&country=IN",
    );
    render(<FeedControls filters={{ topic: "world" }} countries={["IN", "US"]} />);
    fireEvent.change(screen.getByLabelText("Outlet country"), { target: { value: "IN" } });
    expect(push).toHaveBeenCalledWith("/?topic=world&country=IN");
    expect(screen.getByRole("link", { name: "World" })).toHaveAttribute("aria-current", "true");
  });
});

describe("mixNote", () => {
  it("stays quiet on little data and names a lopsided mix", () => {
    expect(mixNote({ left: 4 })).toBeNull();
    expect(mixNote({ left: 4, right: 1 })).toMatch(/leans left/);
    expect(mixNote({ left: 1, "center-right": 4 })).toMatch(/leans right/);
    expect(mixNote({ left: 2, center: 2, right: 2 })).toMatch(/fair mix/);
  });
});
