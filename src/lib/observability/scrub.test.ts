import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  type ScrubbableEvent,
  scrubBreadcrumb,
  scrubEvent,
  scrubText,
  scrubUrl,
} from "./scrub";

const sample = (): ScrubbableEvent => ({
  message: "falha para ana@exemplo.com",
  transaction: "/convite/abcdefghij1234567890xyz",
  exception: {
    values: [
      {
        value: "Failed query: insert into t params: Mercado,12345,x",
        stacktrace: { frames: [{ vars: { secret: 1 } }] },
      },
    ],
  },
  request: {
    url: "https://app.test/extrato?q=padaria",
    headers: {
      "User-Agent": "ua",
      referer: "r",
      Cookie: "c",
      authorization: "a",
    },
    cookies: { a: "b" },
    data: { x: 1 },
    query_string: "q=1",
    env: { a: 1 },
  },
  user: { id: "u", email: "a@b.com" },
  extra: { anything: 1 },
  contexts: {
    runtime: { name: "node", description: "d", notes: "n", amountCents: 1 },
    custom: { a: 1 },
    app: { email: "a@b.com", token: "t" },
  },
  tags: { email: "x@y.com", job: "daily" },
  breadcrumbs: [
    { category: "console", message: "x" },
    { category: "ui.input", message: "y" },
    {
      category: "fetch",
      data: {
        url: "https://app.test/convite/tokensecreto1234567890abc?x=1",
        method: "GET",
        status_code: 200,
        body: "nope",
      },
    },
  ],
});

describe("scrubText", () => {
  it("masks e-mails and money", () => {
    const out = scrubText("a@b.com R$ 1.234,56 -R$ 12,00 e 1.234,56");
    expect(out).not.toMatch(/@|1\.234|12,00/);
    expect(out).toContain("[email]");
    expect(out).toContain("[valor]");
  });

  it("drops Drizzle params", () => {
    const out = scrubText("Failed query: insert ... params: Mercado,12345,x");
    expect(out).not.toContain("Mercado");
    expect(out).not.toContain("12345");
  });

  it("masks bearer tokens and long secrets", () => {
    expect(scrubText("Bearer abc.def")).toBe("Bearer [segredo]");
    expect(scrubText(`k=${"a".repeat(40)}`)).toContain("[segredo]");
  });

  it("keeps long error codes, still masking tokens that resemble them", () => {
    expect(scrubText("PASSKEY_USER_VERIFICATION_REQUIRED")).toBe(
      "PASSKEY_USER_VERIFICATION_REQUIRED",
    );
    expect(scrubText("A".repeat(40))).toBe("[segredo]");
    expect(scrubText("ABCD1234EFGH5678_IJKL9012MNOP3456")).toBe("[segredo]");
    expect(scrubText(`x_${"Ab3_".repeat(10)}`)).toBe("[segredo]");
  });
});

describe("scrubUrl", () => {
  it("drops query and hash, masks invite tokens and ids", () => {
    expect(scrubUrl("https://app/extrato?q=padaria")).toBe(
      "https://app/extrato",
    );
    expect(scrubUrl("/convite/abcxyz?x=1")).toBe("/convite/[token]");
    expect(scrubUrl("/contas/0190c1d2-aaaa-7bbb-8ccc-123456789abc")).toBe(
      "/contas/:id",
    );
  });
});

describe("scrubEvent", () => {
  it("removes request data, user, extra and non-allowlisted headers", () => {
    const out = scrubEvent(sample());
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.data).toBeUndefined();
    expect(out.request?.query_string).toBeUndefined();
    expect(out.request?.env).toBeUndefined();
    expect(out.request?.headers).toEqual({ "User-Agent": "ua" });
    expect(out.request?.url).toBe("https://app.test/extrato");
    expect(out.transaction).toBe("/convite/[token]");
  });

  it("cleans texts, frame vars, contexts and tags", () => {
    const out = scrubEvent(sample());
    const text = JSON.stringify(out);
    expect(text).not.toContain("ana@exemplo.com");
    expect(text).not.toContain("Mercado");
    expect(text).not.toContain("x@y.com");
    expect(text).not.toContain("secret");
    expect(out.contexts?.custom).toBeUndefined();
    expect(out.contexts?.runtime).toEqual({
      name: "node",
      description: "[removido]",
      notes: "[removido]",
      amountCents: "[removido]",
    });
    expect(out.tags).toEqual({ email: "[removido]", job: "daily" });
  });

  it("drops console and input breadcrumbs and cleans fetch ones", () => {
    const out = scrubEvent(sample());
    expect(out.breadcrumbs).toHaveLength(1);
    expect(JSON.stringify(out.breadcrumbs)).not.toContain("tokensecreto");
    expect(out.breadcrumbs?.[0]?.data).toEqual({
      url: "https://app.test/convite/[token]",
      method: "GET",
      status_code: 200,
    });
  });

  it("is idempotent and does not mutate its input", () => {
    const input = sample();
    const snapshot = structuredClone(input);
    const once = scrubEvent(input);
    expect(input).toEqual(snapshot);
    expect(scrubEvent(once)).toEqual(once);
  });

  it("never lets generated e-mails or amounts through any text field", () => {
    const email = fc
      .tuple(
        fc.stringMatching(/^[a-z]{3,10}$/),
        fc.stringMatching(/^[a-z]{3,10}$/),
      )
      .map(([a, b]) => `${a}@${b}.com`);
    const amount = fc
      .tuple(fc.integer({ min: 1, max: 999 }), fc.integer({ min: 0, max: 99 }))
      .map(([r, c]) => `R$ ${r},${String(c).padStart(2, "0")}`);
    fc.assert(
      fc.property(email, amount, (mail, money) => {
        const out = scrubEvent({
          message: `erro ${mail} ${money}`,
          exception: { values: [{ value: `x ${money} y ${mail}` }] },
          transaction: `/rota ${mail}`,
          breadcrumbs: [{ category: "fetch", message: `${mail} ${money}` }],
          contexts: { app: { name: `${mail} ${money}` } },
          tags: { t: `${mail} ${money}` },
        });
        const json = JSON.stringify(out);
        expect(json).not.toContain(mail);
        expect(json).not.toContain(money);
      }),
    );
  });
});

describe("scrubBreadcrumb", () => {
  it("keeps navigation endpoints without query", () => {
    const out = scrubBreadcrumb({
      category: "navigation",
      data: { from: "/a?x=1", to: "/b?y=2", extra: "x" },
    });
    expect(out?.data).toEqual({ from: "/a", to: "/b" });
  });

  it("keeps only attribute names in a click's selector", () => {
    const out = scrubBreadcrumb({
      category: "ui.click",
      message: `div > button[aria-label="Mal"][title='Muito mal'].mood`,
    });
    expect(out?.message).toBe("div > button[aria-label][title].mood");
  });
});

describe("sensitive keys", () => {
  it("removes mood and level values from tags", () => {
    const out = scrubEvent({
      tags: { mood: "2", level: 1, humor: "x", route: "/a" },
    });
    expect(out.tags).toEqual({
      mood: "[removido]",
      level: "[removido]",
      humor: "[removido]",
      route: "/a",
    });
  });

  it("removes habit names and streaks", () => {
    const out = scrubEvent({
      tags: {
        habit: "Treinar",
        habitName: "x",
        streak: 5,
        sequencia: 3,
        route: "/a",
      },
    });
    expect(out.tags).toEqual({
      habit: "[removido]",
      habitName: "[removido]",
      streak: "[removido]",
      sequencia: "[removido]",
      route: "/a",
    });
  });

  it("removes personal goals, their steps and deadlines, keeping metadata", () => {
    const out = scrubEvent({
      tags: {
        goal: "x",
        goalName: "x",
        meta: "x",
        metas: "x",
        steps: "x",
        etapa: "x",
        prazo: "2027-01-01",
        deadline: "2027-01-01",
        metadata: "ok",
        route: "/a",
      },
    });
    expect(out.tags).toEqual({
      goal: "[removido]",
      goalName: "[removido]",
      meta: "[removido]",
      metas: "[removido]",
      steps: "[removido]",
      etapa: "[removido]",
      prazo: "[removido]",
      deadline: "[removido]",
      metadata: "ok",
      route: "/a",
    });
  });

  it("removes the Diário's text, answers, search and previews, keeping metadata", () => {
    const out = scrubEvent({
      tags: {
        journal: "x",
        diario: "x",
        body: "x",
        wentWell: "x",
        went_well: "x",
        worried: "x",
        grateful: "x",
        answers: "x",
        prompt: "x",
        snippet: "x",
        preview: "x",
        q: "x",
        query: "x",
        busca: "x",
        metadata: "ok",
        route: "/a",
      },
    });
    expect(Object.values(out.tags ?? {}).filter((v) => v === "x")).toEqual([]);
    expect(out.tags).toMatchObject({ metadata: "ok", route: "/a" });
    expect(out.tags?.journal).toBe("[removido]");
    expect(out.tags?.q).toBe("[removido]");
  });

  it("removes the weekly focus, highlights and suggestions", () => {
    const out = scrubEvent({
      tags: {
        focus: "x",
        foco: "x",
        weeklyFocus: "x",
        highlights: "x",
        suggestions: "x",
        route: "/a",
      },
    });
    expect(Object.values(out.tags ?? {}).filter((v) => v === "x")).toEqual([]);
    expect(out.tags).toMatchObject({ route: "/a" });
  });

  it("removes the impulse marks", () => {
    const out = scrubEvent({
      tags: {
        impulse: "x",
        impulseMarks: "x",
        gatilho: "x",
        marcacao: "x",
        route: "/a",
      },
    });
    expect(Object.values(out.tags ?? {}).filter((v) => v === "x")).toEqual([]);
    expect(out.tags).toMatchObject({ route: "/a" });
  });

  it("cuts the params of a weekly focus check violation", () => {
    const out = scrubText(
      'Failed query: insert into "weekly_focus" ... violates check constraint "weekly_focus_focus_check" params: user,2026-11-30,Foco secreto da semana',
    );
    expect(out).not.toContain("Foco secreto");
  });

  it("keeps the allowed contexts whole", () => {
    const out = scrubEvent({
      contexts: {
        os: { name: "Android" },
        browser: { name: "Chrome", version: "130" },
        trace: { trace_id: "abc", span_id: "def" },
      },
    });
    expect(out.contexts).toEqual({
      os: { name: "Android" },
      browser: { name: "Chrome", version: "130" },
      trace: { trace_id: "abc", span_id: "def" },
    });
  });

  it("cuts the params of a database error, where the page's text travels", () => {
    const out = scrubText(
      'Failed query: insert into "journal_entries" ... new row for relation "journal_entries" violates check constraint "journal_entries_not_empty" params: 2026-12-03,Querido diário hoje foi difícil',
    );
    expect(out).not.toContain("Querido diário");
    expect(out).not.toContain("difícil");
  });
});
