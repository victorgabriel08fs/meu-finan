import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({ authClient: {} }));
vi.mock("@/components/auth/sign-out", () => ({ signOutTo: vi.fn() }));
vi.mock("@/server/actions/session-lock", () => ({
  sessionPulseAction: vi.fn(),
  unlockWithPinAction: vi.fn(),
  setPinAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { UnlockPanel } = await import("./unlock-panel");
const { IdleLockGuard } = await import("./idle-lock-guard");

const base = {
  userId: "ana",
  name: "Ana Souza",
  email: "ana@exemplo.com",
  minutes: 15,
  google: false,
  variant: "page" as const,
};

describe("UnlockPanel", () => {
  it("leads with the passkey and keeps the password one tap away", () => {
    const html = renderToStaticMarkup(<UnlockPanel {...base} hasPasskey />);
    expect(html).toContain("Prumo bloqueado");
    expect(html).toContain("Bloqueado após 15 minutos sem uso.");
    expect(html).toContain("Ana Souza");
    expect(html).toContain('title="ana@exemplo.com"');
    expect(html).toContain("Desbloquear com passkey");
    expect(html).toContain("Usar senha");
    expect(html).not.toContain('autoComplete="current-password"');
    expect(html).not.toContain("Continuar com o Google");
    expect(html).toContain("Não é você? Sair");
  });

  it("shows the password at once without a passkey, and Google when linked", () => {
    const html = renderToStaticMarkup(
      <UnlockPanel {...base} hasPasskey={false} google minutes={60} />,
    );
    expect(html).toContain("após 1 hora sem uso");
    expect(html).not.toContain("Desbloquear com passkey");
    expect(html).not.toContain("Usar senha");
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain("Continuar com o Google");
    expect(html).toContain(">Desbloquear<");
    // Enabled while empty: submitting says "Digite a senha.".
    expect(html).not.toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });

  it("starts with the padlock closed on the server", () => {
    const html = renderToStaticMarkup(<UnlockPanel {...base} hasPasskey />);
    expect(html).toContain("lucide-lock-keyhole");
    expect(html).not.toContain("lucide-lock-keyhole-open");
  });
});

describe("UnlockPanel with a PIN", () => {
  it("leads with the PIN pad, with the passkey and Esqueci o PIN after it", () => {
    const html = renderToStaticMarkup(
      <UnlockPanel
        {...base}
        hasPasskey
        pin={{ status: "ready", attemptsLeft: 5 }}
      />,
    );
    expect(html).toContain("Digite seu PIN.");
    expect(html).toContain("0 de 6 números");
    expect(html).toContain('aria-label="Apagar"');
    expect(html).toContain("Usar passkey");
    expect(html).toContain("Esqueci o PIN");
    expect(html).not.toContain("Desbloquear com passkey");
    expect(html).not.toContain('autoComplete="current-password"');
    expect(html).not.toContain("<input");
    expect(html).toContain("Não é você? Sair");
  });

  it("opens on the passkey or the password, with a notice, when the PIN is blocked", () => {
    const html = renderToStaticMarkup(
      <UnlockPanel {...base} hasPasskey={false} pin={{ status: "blocked" }} />,
    );
    expect(html).toContain(
      "Muitas tentativas com o PIN. Desbloqueie com a senha.",
    );
    expect(html).toContain(
      "Confirme com a senha. Depois, você cria um PIN novo.",
    );
    expect(html).toContain('autoComplete="current-password"');
    expect(html).not.toContain("de 6 números");
    expect(html).not.toContain("Voltar para o PIN");
  });

  it("is today's screen without a PIN", () => {
    const withNone = renderToStaticMarkup(
      <UnlockPanel {...base} hasPasskey pin={{ status: "none" }} />,
    );
    expect(withNone).toBe(
      renderToStaticMarkup(<UnlockPanel {...base} hasPasskey />),
    );
    expect(withNone).toContain("Confirme que é você.");
  });
});

describe("IdleLockGuard", () => {
  it("covers nothing on the server's first render", () => {
    const html = renderToStaticMarkup(
      <IdleLockGuard
        userId="ana"
        name="Ana"
        email="ana@exemplo.com"
        minutes={15}
        initialRemainingMs={1000}
        hasPasskey
        google={false}
        pin={{ status: "none" }}
      />,
    );
    expect(html).toBe("");
  });

  it("shows the help line only in the password mode, and the brand", () => {
    const pinMode = renderToStaticMarkup(
      <UnlockPanel
        {...base}
        hasPasskey
        pin={{ status: "ready", attemptsLeft: 5 }}
      />,
    );
    expect(pinMode).toContain("Prumo");
    expect(pinMode).not.toContain("Sem como confirmar?");
    const fallback = renderToStaticMarkup(<UnlockPanel {...base} hasPasskey />);
    expect(fallback).toContain("Sem como confirmar?");
  });
});
