import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isFileInside, menuTemplate } from "../desktop/window.mjs";

test("released builds have no reload or developer tools in the menu", () => {
  const roles = (options) =>
    menuTemplate(options).flatMap(({ role, submenu = [] }) => [
      role,
      ...submenu.map((item) => item.role),
    ]);
  const packaged = roles({ packaged: true, mac: true });
  for (const role of ["viewMenu", "reload", "forceReload", "toggleDevTools"]) {
    assert.ok(!packaged.includes(role), role);
  }
  for (const role of ["appMenu", "fileMenu", "editMenu", "windowMenu"]) {
    assert.ok(packaged.includes(role), role);
  }
  assert.ok(roles({ packaged: false, mac: true }).includes("viewMenu"));
});

test("the interface can only read files of the app itself", () => {
  const dist = join(import.meta.dirname, "dist");
  const url = pathToFileURL(dist).href;
  assert.ok(isFileInside(url + "/index.html", dist));
  assert.ok(isFileInside(url + "/assets/a%20b.js?v=1#x", dist));
  for (const outside of [
    "file:///etc/hosts",
    url,
    url + "/../desktop/main.mjs",
    url + "/%2e%2e/desktop/main.mjs",
    url + "/..%2fdesktop/main.mjs",
    url + "-other/index.html",
    "file://server/share/file",
    "not a url",
  ]) {
    assert.ok(!isFileInside(outside, dist), outside);
  }
});
