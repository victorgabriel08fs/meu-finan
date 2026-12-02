import { afterEach, describe, expect, it, vi } from "vitest";
import { goToNotice, NOTICE_HIGHLIGHT_MS } from "./go-to-notice";

function stubPage(href: string, target: HTMLElement | null) {
  const scrollTo = vi.fn();
  vi.stubGlobal("window", {
    location: new URL(href),
    matchMedia: () => ({ matches: false }),
    scrollTo,
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
  });
  const getElementById = vi.fn(() => target);
  vi.stubGlobal("document", { getElementById });
  return { scrollTo, getElementById };
}

function fakeElement() {
  return {
    dataset: {} as Record<string, string>,
    scrollIntoView: vi.fn(),
  } as unknown as HTMLElement & { scrollIntoView: ReturnType<typeof vi.fn> };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("goToNotice", () => {
  it("pushes another page", () => {
    stubPage("http://app.test/inicio", null);
    const push = vi.fn();
    goToNotice("/extrato?status=pendente", push);
    expect(push).toHaveBeenCalledWith("/extrato?status=pendente");
  });

  it("on the same page, scrolls to the spot and outlines it for a moment", () => {
    vi.useFakeTimers();
    const block = fakeElement();
    const { getElementById } = stubPage("http://app.test/inicio", block);
    const push = vi.fn();
    goToNotice("/inicio#bloco-balance", push);
    expect(push).not.toHaveBeenCalled();
    expect(getElementById).toHaveBeenCalledWith("bloco-balance");
    expect(block.scrollIntoView).toHaveBeenCalledWith({
      block: "nearest",
      behavior: "smooth",
    });
    expect(block.dataset.highlight).toBe("");
    vi.advanceTimersByTime(NOTICE_HIGHLIGHT_MS);
    expect(block.dataset.highlight).toBeUndefined();
  });

  it("on the same page without the spot (a hidden block), goes to the top", () => {
    const { scrollTo } = stubPage("http://app.test/inicio", null);
    const push = vi.fn();
    goToNotice("/inicio#bloco-daily-spend", push);
    expect(push).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });
});
