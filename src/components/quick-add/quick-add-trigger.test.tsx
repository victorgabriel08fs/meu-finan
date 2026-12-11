import { renderToString } from "react-dom/server";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vitest";
import { FlagsProvider } from "@/components/flags/flags-provider";
import { defaultFlags, type Flags } from "@/lib/flags/registry";
import { QuickAddFab } from "./quick-add-trigger";

async function render(assistant: boolean) {
  const flags = Promise.resolve<Flags>({
    ...defaultFlags(),
    assistente_pessoal: assistant,
  });
  const { prelude } = await prerender(
    <FlagsProvider flags={flags}>
      <QuickAddFab />
    </FlagsProvider>,
  );
  return new Response(prelude).text();
}

describe("QuickAddFab", () => {
  it("is a plain button without the flag", async () => {
    const html = await render(false);
    expect(html).toContain('aria-label="Nova transação"');
    expect(html).toContain('data-tip="quick-add"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain("data-state");
  });

  it("is the menu's anchor with the flag, same name and tip anchor", async () => {
    const html = await render(true);
    expect(html).toContain('aria-label="Nova transação"');
    expect(html).toContain('data-tip="quick-add"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('data-state="closed"');
  });

  it("shows the plain button while the flags are on their way", () => {
    const html = renderToString(
      <FlagsProvider flags={new Promise<Flags>(() => {})}>
        <QuickAddFab />
      </FlagsProvider>,
    );
    expect(html).toContain('aria-label="Nova transação"');
    expect(html).toContain('aria-haspopup="dialog"');
  });
});
