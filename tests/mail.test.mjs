import test from "node:test";
import assert from "node:assert/strict";
import { welcomeMessage } from "../desktop/mail.mjs";

test("welcome mail uses the AutoPush template and account email", () => {
  const mail = welcomeMessage("new@example.com", "Moin");
  assert.equal(mail.subject, "Welcome to AutoPush");
  assert.match(mail.text, /new@example.com/);
  assert.match(mail.html, /cid:autopush-logo/);
  assert.match(mail.html, /Welcome, Moin/);
  assert.match(mail.html, /admin@moinuddin.site/);
});
