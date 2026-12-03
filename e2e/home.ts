import type { Browser, Page } from "@playwright/test";
import { actionSaved, OWNER_STATE } from "./demo";

// "Personalizar o Início" (doc 02 §6.3), shared by the specs that change
// Ana's Início and must leave it in the default.

export const customizeButton = (page: Page) =>
  page.getByRole("button", { name: "Personalizar o Início" });

export const homeSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Personalizar o Início" });

/** The Server Action of "Personalizar o Início" got its answer. */
export function homeSaved(page: Page) {
  return actionSaved(page, '"blocks"');
}

/**
 * Puts Ana's Início back to the default (a context of its own, so it works
 * even when a test failed halfway). Idempotent: it only acts when the sheet
 * offers "Restaurar padrão".
 */
export async function restoreDefaultHome(
  browser: Browser,
  baseURL: string | undefined,
): Promise<void> {
  const context = await browser.newContext({
    baseURL,
    storageState: OWNER_STATE,
  });
  const page = await context.newPage();
  await page.goto("/inicio");
  await customizeButton(page).click({ timeout: 30_000 });
  const restore = homeSheet(page).getByRole("button", {
    name: "Restaurar padrão",
  });
  if (await restore.isVisible()) {
    const restored = homeSaved(page);
    await restore.click();
    await restored;
  }
  await context.close();
}
