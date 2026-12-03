import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { chromium } from "playwright";
import { getPage, closeBrowser } from "../src/browser.js";

test("Chromium launches and renders content with production-safe context settings", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      acceptDownloads: false,
      javaScriptEnabled: false,
      serviceWorkers: "block"
    });
    try {
      const page = await context.newPage();
      await page.setContent(`<!doctype html>
        <html><head><title>Browser smoke test</title></head>
        <body><main id="content">Static content rendered</main>
        <script>document.title = "JavaScript unexpectedly ran";</script></body></html>`);
      assert.equal(await page.title(), "Browser smoke test");
      assert.equal(await page.locator("#content").innerText(), "Static content rendered");
      assert.equal(await page.evaluate(() => typeof document !== "undefined"), true);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

test("opt-in JavaScript mode executes scripts in an isolated browser context", async () => {
  const previous = process.env.BROWSER_JAVASCRIPT_ENABLED;
  process.env.BROWSER_JAVASCRIPT_ENABLED = "true";
  try {
    const page = await getPage();
    await page.setContent(`<!doctype html><title>before</title>
      <script>document.title = "authorized-js-enabled";</script>`);
    assert.equal(await page.title(), "authorized-js-enabled");
  } finally {
    await closeBrowser();
    if (previous === undefined) delete process.env.BROWSER_JAVASCRIPT_ENABLED;
    else process.env.BROWSER_JAVASCRIPT_ENABLED = previous;
  }
});

test("shared adapter serializes concurrent requests onto one protected page", async () => {
  const pages = await Promise.all(Array.from({ length: 8 }, () => getPage()));
  assert.ok(pages.every(candidate => candidate === pages[0]), "all callers must receive the same serialized page");
  await closeBrowser();
});

test("Chromium CDP endpoint accepts a Playwright connectOverCDP session", async () => {
  const portServer = createServer();
  await new Promise<void>(resolve => portServer.listen(0, "127.0.0.1", resolve));
  const address = portServer.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolve, reject) => portServer.close(error => error ? reject(error) : resolve()));

  const launched = await chromium.launch({
    headless: true,
    args: [`--remote-debugging-port=${port}`, "--remote-debugging-address=127.0.0.1"]
  });
  let cdpBrowser: Awaited<ReturnType<typeof chromium.connectOverCDP>> | undefined;
  try {
    let wsEndpoint = "";
    for (let attempt = 0; attempt < 30 && !wsEndpoint; attempt++) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/version`);
        if (response.ok) {
          const data = await response.json() as { webSocketDebuggerUrl?: string };
          wsEndpoint = data.webSocketDebuggerUrl ?? "";
        }
      } catch { /* Chromium may still be starting its CDP listener. */ }
      if (!wsEndpoint) await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(wsEndpoint, "Chromium CDP websocket endpoint did not become available");
    cdpBrowser = await chromium.connectOverCDP(wsEndpoint);
    const context = await cdpBrowser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.setContent("<title>CDP smoke</title><p>CDP connected</p>");
    assert.equal(await page.title(), "CDP smoke");
    await context.close();
  } finally {
    if (cdpBrowser) await cdpBrowser.close().catch(() => undefined);
    await launched.close().catch(() => undefined);
  }
});

import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

test("separate browser-server processes do not share cookies or page state", () => {
  const moduleUrl = pathToFileURL(resolve("src/browser.ts")).href;
  const runChild = (mode: "write" | "read") => {
    const script = `
      import { getPage, closeBrowser } from ${JSON.stringify(moduleUrl)};
      try {
        const page = await getPage();
        if (${JSON.stringify(mode)} === "write") {
          await page.context().addCookies([{
            name: "project_boundary",
            value: "alpha-only",
            domain: "example.com",
            path: "/"
          }]);
          console.log("writer-cookie-created");
        } else {
          const cookies = await page.context().cookies();
          if (cookies.some(cookie => cookie.name === "project_boundary")) {
            throw new Error("Cookie crossed an independent process boundary");
          }
          console.log("reader-cookie-isolated");
        }
      } finally {
        await closeBrowser();
      }
    `;
    return spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {
      encoding: "utf8",
      timeout: 45000,
      env: { ...process.env, BROWSER_ALLOWED_DOMAINS: "example.com", BROWSER_HEADLESS: "true" }
    });
  };

  const writer = runChild("write");
  assert.equal(writer.status, 0, writer.stderr || writer.stdout);
  assert.match(writer.stdout, /writer-cookie-created/);

  const reader = runChild("read");
  assert.equal(reader.status, 0, reader.stderr || reader.stdout);
  assert.match(reader.stdout, /reader-cookie-isolated/);
});
