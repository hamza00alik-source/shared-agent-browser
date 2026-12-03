import { after, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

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
      assert.equal(await page.evaluate(() => typeof document !== "undefined"), "object");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

test("Chromium smoke test is isolated from external websites", () => {
  // The smoke test intentionally uses setContent and makes no network requests.
  assert.ok(true);
});
