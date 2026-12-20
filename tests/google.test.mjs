import test from "node:test";
import assert from "node:assert/strict";
import { desktopClient } from "../desktop/google.mjs";
import { connect } from "../desktop/providers.mjs";

test("publisher registration excludes unrelated environment values", () => {
  assert.equal(desktopClient({}), undefined);
  const env = {
    AUTOPUSH_GOOGLE_CLIENT_ID: "studio.apps.googleusercontent.com",
    AUTOPUSH_GOOGLE_CLIENT_SECRET: "mock",
    XAI_API_KEY: "unrelated",
  };
  assert.deepEqual(desktopClient(env), {
    client_id: "studio.apps.googleusercontent.com",
    client_secret: "mock",
  });
  assert.throws(() =>
    desktopClient({ ...env, AUTOPUSH_GOOGLE_CLIENT_SECRET: "" }),
  );
  assert.throws(() =>
    desktopClient({ ...env, AUTOPUSH_GOOGLE_CLIENT_ID: "invalid" }),
  );
});
test("Google cancellation closes sign-in without storing a channel", async () => {
  let callback;
  await assert.rejects(
    connect({ client_id: "example" }, async (url) => {
      const params = new URL(url).searchParams;
      const target = new URL(params.get("redirect_uri"));
      target.searchParams.set("state", params.get("state"));
      target.searchParams.set("error", "access_denied");
      callback = fetch(target);
      await callback;
    }),
    /cancelled/,
  );
  const result = await callback;
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.match(await result.text(), /Sign-in didn’t finish/);
});
