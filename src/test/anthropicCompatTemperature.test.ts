import { afterEach, expect, it, vi } from "vitest";
import { anthropicCompatFetch } from "../../supabase/functions/_shared/anthropic-compat";

declare global {
  var Deno: { env: { get(name: string): string | undefined } };
}

afterEach(() => vi.unstubAllGlobals());

it("omet temperature pour claude-sonnet-5-5 sans changer les autres paramètres", async () => {
  vi.stubGlobal("Deno", { env: { get: () => "local-test-only" } });
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    id: "local-response", content: [], stop_reason: "end_turn",
  }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);

  await anthropicCompatFetch({ body: JSON.stringify({
    temperature: 0, max_tokens: 32000, top_p: 0.9,
    messages: [{ role: "user", content: "Dossier simulé" }],
  }) });

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://api.anthropic.com/v1/messages");
  const body = JSON.parse(init.body);
  expect(body.model).toBe("claude-sonnet-5-5");
  expect(body).not.toHaveProperty("temperature");
  expect(body.max_tokens).toBe(32000);
  expect(body.top_p).toBe(0.9);
  expect(body.messages).toEqual([{ role: "user", content: "Dossier simulé" }]);
});