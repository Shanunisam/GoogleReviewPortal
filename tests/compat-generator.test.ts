import { afterEach, describe, expect, it, vi } from "vitest";
import { createCompatDraftGenerator, pickDraftGenerator } from "@/server/draft-generator";

const req = { rating: 2, tags: ["Waiting time"], comment: "Waited 40 minutes", language: "en" as const, tone: "natural" as const, businessName: "Cafe" };
const cfg = { baseUrl: "https://api.example.com/v1/", apiKey: "k", model: "m" };

function fetchReturning(status: number, body: unknown) {
  return vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
}
const chat = (content: string, finish = "stop") => ({ choices: [{ finish_reason: finish, message: { content } }] });

afterEach(() => vi.unstubAllEnvs());

describe("OpenAI-compatible draft generator (free test keys)", () => {
  it("posts to chat/completions and returns the parsed draft", async () => {
    const f = fetchReturning(200, chat('{"draft":"We waited 40 minutes.","needs_more_detail":false}'));
    const r = await createCompatDraftGenerator(cfg, f as never).generate(req);
    expect(r).toEqual({ draft: "We waited 40 minutes.", needsMoreDetail: false });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.example.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(JSON.parse(init.body as string)).toMatchObject({ model: "m", max_tokens: 800 });
  });

  it("accepts JSON wrapped in a code fence", async () => {
    const f = fetchReturning(200, chat('```json\n{"draft":"Ok.","needs_more_detail":false}\n```'));
    expect((await createCompatDraftGenerator(cfg, f as never).generate(req)).draft).toBe("Ok.");
  });

  it("throws on HTTP errors, truncation and non-JSON output", async () => {
    await expect(createCompatDraftGenerator(cfg, fetchReturning(429, {}) as never).generate(req)).rejects.toThrow();
    await expect(createCompatDraftGenerator(cfg, fetchReturning(200, chat('{"draft":"x"', "length")) as never).generate(req)).rejects.toThrow();
    await expect(createCompatDraftGenerator(cfg, fetchReturning(200, chat("Sure! Here is a review")) as never).generate(req)).rejects.toThrow();
  });

  it("uses the test key when all DRAFT_ settings are set, otherwise the next option", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("DRAFT_API_KEY", "x");
    vi.stubEnv("DRAFT_API_URL", "https://api.groq.com/openai/v1");
    vi.stubEnv("DRAFT_MODEL", "some-free-model");
    expect(pickDraftGenerator().model).toBe("some-free-model");
    vi.stubEnv("DRAFT_MODEL", "");
    expect(pickDraftGenerator().model).toBe("rules-v1");
    vi.stubEnv("DRAFT_MODEL", "some-free-model");
    vi.stubEnv("DRAFT_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-test");
    expect(pickDraftGenerator().model).toBe("claude-haiku-5-5");
  });
});
