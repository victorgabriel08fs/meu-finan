import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REQUEST_PATH_HEADER } from "@/lib/security/idle-lock";
import { config, MIN_TOKEN_LENGTH, proxy } from "./proxy";

afterEach(() => vi.unstubAllEnvs());

const call = () =>
  proxy(new NextRequest("http://localhost:3000/recuperar")).headers;

describe("proxy token gate", () => {
  it("closes /recuperar for a short token and opens it at the minimum", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("RECOVERY_TOKEN", "x".repeat(MIN_TOKEN_LENGTH - 1));
    expect(call().get("x-middleware-rewrite")).toContain("/nao-encontrada");
    vi.stubEnv("RECOVERY_TOKEN", "x".repeat(MIN_TOKEN_LENGTH));
    expect(call().get("x-middleware-next")).toBe("1");
  });
});

describe("proxy matcher", () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`);

  it("deixa passar as imagens públicas (crawlers e o iOS vão sem cookie)", () => {
    for (const path of [
      "/opengraph-image",
      "/opengraph-image-abc123",
      "/twitter-image",
      "/twitter-image-abc123",
      "/splash/dark-1170x2532.png",
      "/icons/icon-192.png",
      "/apple-icon",
    ]) {
      expect(matcher.test(path), path).toBe(false);
    }
  });

  it("deixa os termos e a política públicos, com ou sem sessão", () => {
    for (const path of ["/termos", "/privacidade"]) {
      expect(matcher.test(path), path).toBe(false);
    }
  });

  it("protege /aceitar-termos como qualquer tela", () => {
    expect(matcher.test("/aceitar-termos")).toBe(true);
  });

  it("continua protegendo as telas e as APIs", () => {
    for (const path of ["/inicio", "/api/x", "/admin", "/convite/abc"]) {
      expect(matcher.test(path), path).toBe(true);
    }
  });
});

describe("proxy request path", () => {
  const COOKIE = "better-auth.session_token=abc.def";
  const forwarded = (response: Response, name: string) =>
    response.headers.get(`x-middleware-request-${name}`);

  it("hands the page its path and query, overwriting the client's", () => {
    const response = proxy(
      new NextRequest("http://localhost:3000/extrato?mes=2026-12&_rsc=xyz", {
        headers: { cookie: COOKIE, [REQUEST_PATH_HEADER]: "//evil.example" },
      }),
    );
    expect(forwarded(response, REQUEST_PATH_HEADER)).toBe(
      "/extrato?mes=2026-12",
    );
  });

  it("leaves the API routes alone", () => {
    const response = proxy(
      new NextRequest("http://localhost:3000/api/notificacoes", {
        headers: { cookie: COOKIE },
      }),
    );
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(forwarded(response, REQUEST_PATH_HEADER)).toBeNull();
  });

  it("sends /desbloquear without a session to /entrar, keeping the way back", () => {
    const response = proxy(
      new NextRequest(
        "http://localhost:3000/desbloquear?voltar=%2Fextrato%3Fmes%3D2026-12",
      ),
    );
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/entrar");
    expect(location.searchParams.get("voltar")).toBe("/extrato?mes=2026-12");
  });
});
