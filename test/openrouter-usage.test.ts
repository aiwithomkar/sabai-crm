import { describe, expect, it } from "vitest";
import { normalizeOpenRouterUsage } from "@/lib/ai/openrouter";

describe("OpenRouter usage accounting", () => {
  it("captures provider token and cost fields from usage responses", () => {
    const usage = normalizeOpenRouterUsage(
      {
        id: "gen_test_123",
        usage: {
          prompt_tokens: 194,
          completion_tokens: 20,
          total_tokens: 214,
          cost: 0.0001082,
          completion_tokens_details: {
            reasoning_tokens: 4
          },
          prompt_tokens_details: {
            cached_tokens: 100,
            cache_write_tokens: 50
          }
        }
      },
      "google/gemini-2.5-flash"
    );

    expect(usage.providerGenerationId).toBe("gen_test_123");
    expect(usage.promptTokens).toBe(194);
    expect(usage.completionTokens).toBe(20);
    expect(usage.totalTokens).toBe(214);
    expect(usage.reasoningTokens).toBe(4);
    expect(usage.cachedTokens).toBe(100);
    expect(usage.cacheWriteTokens).toBe(50);
    expect(usage.aiCostCredits).toBe(0.0001082);
    expect(usage.aiCostUsd).toBe(0.0001082);
    expect(usage.usageSource).toBe("openrouter_usage");
  });

  it("labels Gemini 2.5 Flash cost as estimated when usage has tokens but no cost", () => {
    const usage = normalizeOpenRouterUsage(
      {
        id: "gen_without_cost",
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 2000,
          total_tokens: 3000
        }
      },
      "google/gemini-2.5-flash"
    );

    expect(usage.aiCostCredits).toBe(0);
    expect(usage.aiCostUsd).toBeCloseTo(0.0053, 8);
    expect(usage.usageSource).toBe("price_estimate");
  });

  it("returns zero-cost accounting when no usage is available", () => {
    const usage = normalizeOpenRouterUsage({ id: "gen_no_usage" }, "google/gemini-2.5-flash");

    expect(usage.providerGenerationId).toBe("gen_no_usage");
    expect(usage.totalTokens).toBe(0);
    expect(usage.aiCostUsd).toBe(0);
    expect(usage.usageSource).toBe("none");
  });
});
