import { renderToString } from "react-dom/server";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vitest";
import { FlagsProvider } from "@/components/flags/flags-provider";
import { defaultFlags, type Flags } from "@/lib/flags/registry";
import { BottomNavView } from "./bottom-nav";

async function render(assistant: boolean, pathname: string | null = "/inicio") {
  const value = Promise.resolve<Flags>({
    ...defaultFlags(),
    assistente_pessoal: assistant,
  });
  const { prelude } = await prerender(
    <FlagsProvider flags={value}>
      <BottomNavView pathname={pathname} />
    </FlagsProvider>,
  );
  return new Response(prelude).text();
}

describe("BottomNavView", () => {
  it("keeps Planejar as the third tab without the flag", async () => {
    const html = await render(false);
    expect(html).toContain('href="/planejar/orcamentos"');
    expect(html).not.toContain('href="/assistente"');
  });

  it("swaps Planejar for the Assistente with the flag", async () => {
    const html = await render(true);
    expect(html).toContain('href="/assistente"');
    expect(html).not.toContain('href="/planejar');
  });

  it("marks the Assistente as current under /assistente/*", async () => {
    const html = await render(true, "/assistente/humor");
    const link = html.match(/<a[^>]*href="\/assistente"[^>]*>/)?.[0];
    expect(link).toContain('aria-current="page"');
  });

  it("leaves the third slot empty until the flags arrive", () => {
    const pending = new Promise<Flags>(() => {});
    const html = renderToString(
      <FlagsProvider flags={pending}>
        <BottomNavView pathname="/inicio" />
      </FlagsProvider>,
    );
    expect(html).not.toContain("/planejar");
    expect(html).not.toContain('href="/assistente"');
    expect(html).toContain('aria-hidden="true" class="flex min-w-0"');
  });
});
