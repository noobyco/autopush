import test from "node:test";
import assert from "node:assert/strict";
import {
  profiles,
  expiration,
  prune,
  storedProfiles,
  summary,
  add,
  change,
  jobAccounts,
  grokProfile,
} from "../desktop/accounts.mjs";
import { inspectKey } from "../desktop/providers.mjs";

const account = {
  id: "channel-a",
  name: "Channel",
  refresh: "private-token",
  client: { client_secret: "secret" },
};
const personal = "xai-personal-key";
test("legacy vault migrates with saved key preferred and environment key excluded from disk", () => {
  const state = profiles({ key: personal, account }, "xai-from-env");
  assert.equal(state.grok.length, 2);
  assert.equal(state.grokId, state.grok[0].id);
  assert.equal(state.youtubeId, account.id);
  assert.equal(profiles({ key: personal }, personal).grok.length, 1);
  const disk = storedProfiles(state);
  assert.ok(!JSON.stringify(disk).includes("xai-from-env"));
  const publicData = JSON.stringify(summary(state));
  for (const value of [personal, "xai-from-env", "private-token", "secret"])
    assert.ok(!publicData.includes(value));
  assert.deepEqual(profiles(disk, "xai-from-env"), state);
});
test("switches persist, channel reauth replaces tokens, removed accounts cannot be substituted", () => {
  let state = profiles({ key: personal, account });
  const job = {
    grokId: state.grokId,
    channel: state.youtubeId,
    state: "Queued",
  };
  state = add(state, "grok", grokProfile("xai-business", "Work"));
  state = add(state, "youtube", { ...account, id: "channel-b" });
  const reload = profiles(storedProfiles(state));
  assert.equal(reload.youtubeId, "channel-b");
  assert.equal(reload.grokId, state.grokId);
  assert.equal(jobAccounts(reload, job).grok.key, personal);
  const reauth = add(state, "youtube", { ...account, refresh: "new" });
  assert.equal(reauth.youtube.length, 2);
  assert.equal(jobAccounts(reauth, job).youtube.refresh, "new");
  for (const [provider, id] of [
    ["grok", job.grokId],
    ["youtube", job.channel],
  ]) {
    assert.throws(() => change(state, { provider, id }, true, [job]), /in use/);
    const removed = change(state, { provider, id }, true, []);
    assert.throws(() => jobAccounts(removed, job), /Reconnect/);
  }
  assert.throws(
    () => add(state, "grok", grokProfile(personal, "Duplicate")),
    /already connected/,
  );
});
test("Grok key check uses metadata only, rejects disabled keys and hides provider errors", async (t) => {
  const replies = [
    Response.json({ name: "Studio" }),
    Response.json({ team_blocked: true }),
    new Response(personal, { status: 401 }),
  ];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.ok(url.endsWith("/v1/api-key"));
    assert.equal(opts.headers.Authorization, "Bearer " + personal);
    return replies.shift();
  });
  assert.equal((await inspectKey("grok", personal)).name, "Studio");
  await assert.rejects(inspectKey("grok", personal), /disabled/);
  await assert.rejects(inspectKey("grok", personal), /rejected/);
});
test("local sign-out deadlines include calendar month-end and never", () => {
  const now = Date.UTC(2028, 0, 31, 12);
  for (const term of ["1", "3", "7", "14"])
    assert.equal(expiration(term, now), now + Number(term) * 86400000);
  assert.equal(expiration("month", now), Date.UTC(2028, 1, 29, 12));
  assert.equal(expiration("never", now), null);
  assert.throws(() => expiration("Forever", now));
});
test("expired profiles cannot be used for queued work even if a replacement is connected", () => {
  const original = grokProfile(personal, "Personal");
  const other = grokProfile("other", "Other");
  const accounts = profiles({
    grok: [{ ...original, expiresAt: 1 }, other],
    youtube: [{ ...account, expiresAt: 2 }],
  });
  const job = { grokId: original.id, channel: account.id };
  assert.equal(prune(accounts, 0), accounts);
  assert.equal(prune(accounts, 1).grokId, other.id);
  assert.equal(prune(accounts, 1).youtube.length, 1);
  assert.equal(prune(accounts, 2).youtube.length, 0);
  assert.throws(() => jobAccounts(accounts, job), /Grok/);
  assert.throws(
    () => jobAccounts(accounts, { ...job, local: true }),
    /YouTube/,
  );
});
