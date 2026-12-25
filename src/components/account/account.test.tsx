import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConvexError } from "convex/values";
import { getFunctionName, type FunctionReference } from "convex/server";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Following } from "@/components/account/Following";
import { ResultView } from "@/components/account/ResultView";
import { SettingsPanel } from "@/components/account/SettingsPanel";
import { VerifyForm } from "@/components/account/VerifyForm";
import { readingLog, recordRead } from "@/lib/readingLog";

const state = vi.hoisted(() => ({
  signedIn: true,
  data: {} as Record<string, unknown>,
  call: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("convex/react", () => {
  type Ref = FunctionReference<"query">;
  const caller = (ref: Ref) => (args?: unknown) => state.call(getFunctionName(ref), args);
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: state.signedIn }),
    useQuery: (ref: Ref, args?: unknown) =>
      args === "skip" ? undefined : state.data[getFunctionName(ref)],
    useMutation: caller,
    useAction: caller,
  };
});

beforeEach(() => {
  state.signedIn = true;
  state.data = {
    "usage:mine": { used: 5, limit: 20 },
    "topics:list": ["budget"],
    "alerts:listMine": {
      unread: 1,
      alerts: [
        {
          id: "a1",
          topic: "budget",
          storySlug: "budget-day",
          storyTitle: "Budget day",
          createdAt: Date.now(),
          readAt: null,
        },
      ],
    },
    "stories:forYou": [],
    "follows:mine": { outletIds: ["the-hindu"] },
    "newsletter:mySubscription": { enabled: false, email: "a@example.com", available: true },
    "disputes:listMine": [],
  };
  state.call.mockReset().mockResolvedValue(undefined);
  state.push.mockReset();
});

describe("VerifyForm", () => {
  it("opens the result, and shows what is left today", async () => {
    state.call.mockResolvedValue({ slug: "abc" });
    render(<VerifyForm initial="The moon is cheese" />);
    expect(screen.getByText("15 of 20 AI requests left today")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check it" }));
    await waitFor(() => expect(state.push).toHaveBeenCalledWith("/result/abc"));
    expect(state.call).toHaveBeenCalledWith("verify:run", { content: "The moon is cheese" });
  });

  it("recovers after an error and keeps the text", async () => {
    state.call.mockRejectedValue(new ConvexError("You have used today's 20 AI requests."));
    render(<VerifyForm initial="The moon is cheese" />);
    fireEvent.click(screen.getByRole("button", { name: "Check it" }));
    expect(await screen.findByText(/used today's 20/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check it" })).toBeEnabled();
    expect(screen.getByRole("textbox")).toHaveValue("The moon is cheese");
  });

  it("carries the claim through sign-in", () => {
    state.signedIn = false;
    render(<VerifyForm initial="A & B" />);
    const href = screen.getByRole("link", { name: "Sign in to check" }).getAttribute("href")!;
    const back = new URL(href, "https://x.test").searchParams.get("redirect_url")!;
    expect(new URL(back, "https://x.test").searchParams.get("q")).toBe("A & B");
  });
});

describe("ResultView", () => {
  it("does not call a partly true claim true, and warns when nothing is cited", () => {
    state.data["verifications:getBySlug"] = {
      id: "v1",
      slug: "abc",
      claim: "Claim",
      articleUrl: null,
      veracity: "partially-true",
      confidence: 60,
      explanation: "Because.",
      correctedInfo: null,
      sources: [],
      createdAt: Date.now(),
      isMine: false,
    };
    render(<ResultView slug="abc" />);
    expect(screen.getByText("Partly supported")).toBeInTheDocument();
    expect(screen.getByText(/cited no sources/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("explains a missing result", () => {
    state.data["verifications:getBySlug"] = null;
    render(<ResultView slug="gone" />);
    expect(screen.getByText("This result is not available")).toBeInTheDocument();
  });
});

describe("Following", () => {
  it("adds and removes topics, and marks an opened alert read", async () => {
    render(<Following />);
    fireEvent.change(screen.getByLabelText("Topic to follow"), { target: { value: "monsoon" } });
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));
    await waitFor(() => expect(screen.getByLabelText("Topic to follow")).toHaveValue(""));
    expect(state.call).toHaveBeenCalledWith("topics:follow", { topic: "monsoon" });
    fireEvent.click(screen.getByRole("button", { name: "Unfollow budget" }));
    await waitFor(() =>
      expect(state.call).toHaveBeenCalledWith("topics:unfollow", { topic: "budget" }),
    );
    fireEvent.click(screen.getByRole("link", { name: "Budget day" }));
    expect(state.call).toHaveBeenCalledWith("alerts:markRead", { id: "a1" });
  });

  it("asks signed-out readers to sign in", () => {
    state.signedIn = false;
    render(<Following />);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("SettingsPanel", () => {
  const outlets = [
    {
      id: "the-hindu",
      name: "The Hindu",
      domain: "thehindu.com",
      biasLabel: "center-left",
      factuality: "high",
      ownership: "independent",
      country: "IN",
      ratingSource: null,
    },
  ];

  it("sends a rating suggestion", async () => {
    render(<SettingsPanel outlets={outlets} />);
    fireEvent.change(screen.getByLabelText("Outlet"), { target: { value: "thehindu.com" } });
    fireEvent.change(screen.getByLabelText("Reason"), {
      target: { value: "Because of these examples." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send suggestion" }));
    expect(await screen.findByText("Sent. Thank you.")).toBeInTheDocument();
    expect(state.call).toHaveBeenCalledWith("disputes:submit", {
      outletDomain: "thehindu.com",
      proposedBias: undefined,
      note: "Because of these examples.",
    });
  });

  it("repeats deletion until everything is gone, and clears this browser", async () => {
    vi.stubGlobal("confirm", () => true);
    recordRead("the-hindu", "center-left");
    state.call.mockResolvedValueOnce({ done: false }).mockResolvedValueOnce({ done: true });
    render(<SettingsPanel outlets={outlets} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete my data" }));
    expect(await screen.findByText("Your data has been deleted.")).toBeInTheDocument();
    expect(state.call).toHaveBeenCalledTimes(2);
    expect(readingLog()).toEqual([]);
  });
});
