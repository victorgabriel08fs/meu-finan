import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({ authClient: {} }));
vi.mock("@/components/auth/sign-out", () => ({ signOutTo: vi.fn() }));
vi.mock("@/server/actions/session-lock", () => ({
  sessionPulseAction: vi.fn(),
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
    expect(html).toContain(
      "Por segurança, o Prumo bloqueia depois de 15 minutos sem uso.",
    );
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
    expect(html).toContain("depois de 1 hora sem uso");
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
      />,
    );
    expect(html).toBe("");
  });
});
