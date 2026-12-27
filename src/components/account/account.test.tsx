import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Following, SignInToFollow } from "@/components/account/Following";
import { ResultView } from "@/components/account/ResultView";
import { SettingsPanel } from "@/components/account/SettingsPanel";
import { VerifyForm } from "@/components/account/VerifyForm";
import { OutletDirectory } from "@/components/OutletDirectory";
import { readingLog, recordRead } from "@/lib/readingLog";

const state = vi.hoisted(() => ({
  signedIn: true,
  call: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: state.push }),
  usePathname: () => "/sources",
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: state.signedIn }),
  UserButton: () => null,
}));
vi.mock("@/lib/actions", () => {
  const action =
    (name: string) =>
    (...args: unknown[]) =>
      state.call(name, ...args);
  return Object.fromEntries(
    [
      "setFollowing",
      "followTopic",
      "unfollowTopic",
      "markAlertsRead",
      "setSubscription",
      "submitDispute",
      "deleteMyData",
      "factCheck",
      "removeFactCheck",
    ].map((name) => [`${name}Action`, action(name)]),
  );
});

const usage = { used: 5, limit: 20 };
const outlets = [
  {
    id: "the-hindu",
    name: "The Hindu",
    domain: "thehindu.com",
    biasLabel: "center-left",
    factuality: "high",
    ownership: "independent",
    country: "IN",
    ratingSource: "manual-seed",
  },
];

beforeEach(() => {
  state.signedIn = true;
  state.call.mockReset().mockResolvedValue({ ok: true, value: undefined });
  state.push.mockReset();
});

describe("VerifyForm", () => {
  it("opens the result, and shows what is left today", async () => {
    state.call.mockResolvedValue({ ok: true, value: "abc" });
    render(<VerifyForm initial="The moon is cheese" usage={usage} />);
    expect(screen.getByText("15 of 20 AI requests left today")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check it" }));
    await waitFor(() => expect(state.push).toHaveBeenCalledWith("/result/abc"));
    expect(state.call).toHaveBeenCalledWith("factCheck", "The moon is cheese");
  });

  it("recovers after an error and keeps the text", async () => {
    state.call.mockResolvedValue({ ok: false, error: "You have used today's 20 AI requests." });
    render(<VerifyForm initial="The moon is cheese" usage={usage} />);
    fireEvent.click(screen.getByRole("button", { name: "Check it" }));
    expect(await screen.findByText(/used today's 20/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check it" })).toBeEnabled();
    expect(screen.getByRole("textbox")).toHaveValue("The moon is cheese");
  });

  it("carries the claim through sign-in", () => {
    render(<VerifyForm initial="A & B" usage={null} />);
    const href = screen.getByRole("link", { name: "Sign in to check" }).getAttribute("href")!;
    const back = new URL(href, "https://x.test").searchParams.get("redirect_url")!;
    expect(new URL(back, "https://x.test").searchParams.get("q")).toBe("A & B");
  });
});

describe("ResultView", () => {
  it("does not call a partly true claim true, and warns when nothing is cited", () => {
    const result = {
      id: 1,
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
    render(<ResultView result={result} />);
    expect(screen.getByText("Partly supported")).toBeInTheDocument();
    expect(screen.getByText(/cited no sources/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("explains a missing result", () => {
    render(<ResultView result={null} />);
    expect(screen.getByText("This result is not available")).toBeInTheDocument();
  });
});

describe("Following", () => {
  const alert = {
    id: 7,
    topic: "budget",
    storySlug: "budget-day",
    storyTitle: "Budget day",
    createdAt: Date.now(),
    readAt: null,
  };

  it("adds and removes topics, and marks an opened alert read", async () => {
    render(<Following stories={[]} outletCount={1} topics={["budget"]} alerts={[alert]} />);
    fireEvent.change(screen.getByLabelText("Topic to follow"), { target: { value: "monsoon" } });
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));
    await waitFor(() => expect(screen.getByLabelText("Topic to follow")).toHaveValue(""));
    expect(state.call).toHaveBeenCalledWith("followTopic", "monsoon");
    fireEvent.click(screen.getByRole("button", { name: "Unfollow budget" }));
    await waitFor(() => expect(state.call).toHaveBeenCalledWith("unfollowTopic", "budget"));
    fireEvent.click(screen.getByRole("link", { name: "Budget day" }));
    await waitFor(() => expect(screen.queryByText(/New:/)).not.toBeInTheDocument());
    expect(state.call).toHaveBeenCalledWith("markAlertsRead", 7);
  });

  it("asks signed-out readers to sign in", () => {
    render(<SignInToFollow />);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });
});

describe("OutletDirectory", () => {
  const show = () => render(<OutletDirectory outlets={outlets} followedIds={[]} />);

  it("follows an outlet, and undoes it when saving fails", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Follow The Hindu" }));
    expect(await screen.findByRole("button", { name: "Unfollow The Hindu" })).toBeInTheDocument();
    expect(state.call).toHaveBeenCalledWith("setFollowing", "the-hindu", true);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Unfollow The Hindu" })).toHaveAttribute(
        "aria-busy",
        "false",
      ),
    );
    state.call.mockResolvedValue({ ok: false, error: "No connection." });
    fireEvent.click(screen.getByRole("button", { name: "Unfollow The Hindu" }));
    expect(await screen.findByText("No connection.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unfollow The Hindu" })).toBeInTheDocument();
  });

  it("sends signed-out readers to sign in", () => {
    state.signedIn = false;
    show();
    fireEvent.click(screen.getByRole("button", { name: "Follow The Hindu" }));
    expect(state.push).toHaveBeenCalledWith("/sign-in?redirect_url=%2Fsources");
    expect(state.call).not.toHaveBeenCalled();
  });
});

describe("SettingsPanel", () => {
  const show = () =>
    render(
      <SettingsPanel
        outlets={outlets}
        subscription={{ enabled: false, email: null, available: true }}
        disputes={[]}
      />,
    );

  it("sends a rating suggestion", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Outlet"), { target: { value: "thehindu.com" } });
    fireEvent.change(screen.getByLabelText("Reason"), {
      target: { value: "Because of these examples." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send suggestion" }));
    expect(await screen.findByText("Sent. Thank you.")).toBeInTheDocument();
    expect(state.call).toHaveBeenCalledWith("submitDispute", {
      outletDomain: "thehindu.com",
      proposedBias: undefined,
      note: "Because of these examples.",
    });
  });

  it("deletes the reader's data, and clears this browser", async () => {
    vi.stubGlobal("confirm", () => true);
    recordRead("the-hindu", "center-left");
    show();
    fireEvent.click(screen.getByRole("button", { name: "Delete my data" }));
    expect(await screen.findByText("Your data has been deleted.")).toBeInTheDocument();
    expect(state.call).toHaveBeenCalledWith("deleteMyData");
    expect(readingLog()).toEqual([]);
  });

  it("keeps this browser's history when deletion fails", async () => {
    vi.stubGlobal("confirm", () => true);
    recordRead("the-hindu", "center-left");
    state.call.mockResolvedValue({ ok: false, error: "Please sign in to continue." });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Delete my data" }));
    expect(await screen.findByText("Please sign in to continue.")).toBeInTheDocument();
    expect(readingLog()).toHaveLength(1);
  });
});
