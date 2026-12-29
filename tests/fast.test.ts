import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFastToRequest, createFastState, isFastEligibleModel } from "../lib/fast.ts";

test("Fast is session-only and isolated by model and provider", () => {
  const fast = createFastState();
  const model = { id: "gpt-6.1-terra", provider: "openai" };
  const other = { ...model, provider: "openai-codex" };
  assert.equal(fast.isEnabled(model), false);
  assert.equal(fast.toggle(model), true);
  assert.equal(fast.isEnabled(other), false);
  assert.equal(createFastState().isEnabled(model), false);
  fast.start({}, false);
  assert.equal(fast.isEnabled(model), false);
});

test("only a matching reload consumes a Fast handoff across module loads", async () => {
  const session = {};
  const model = { provider: "openai", id: "gpt-6" };
  const old = createFastState();
  old.toggle(model);
  old.saveForReload(session);
  const reloaded: typeof import("../lib/fast.ts") = await import(new URL("../lib/fast.ts?reload", import.meta.url).href);
  assert.notEqual(reloaded.createFastState, createFastState);
  const fresh = reloaded.createFastState();
  fresh.start({}, true);
  assert.equal(fresh.isEnabled(model), false);
  fresh.start(session, true);
  assert.equal(fresh.isEnabled(model), true);
  fresh.start(session, true);
  assert.equal(fresh.isEnabled(model), false);
  old.saveForReload(session);
  fresh.start(session, false);
  fresh.start(session, true);
  assert.equal(fresh.isEnabled(model), false);
});

test("OpenAI provider eligibility and request decoration", () => {
  for (const provider of ["openai", "openai-codex"]) assert.equal(isFastEligibleModel({ id: "gpt-6.1-terra", provider } as never), true);
  assert.equal(isFastEligibleModel({ id: "gpt-6.1-terra", provider: "other" } as never), false);
  const body = { model: "gpt-6.1-terra", input: [] };
  assert.equal(applyFastToRequest(body, body.model, false), undefined);
  assert.equal(applyFastToRequest({ ...body, service_tier: "default" }, body.model, true), undefined);
  assert.deepEqual(applyFastToRequest(body, body.model, true), { ...body, service_tier: "priority" });
});
