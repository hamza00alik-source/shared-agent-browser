import { test } from "node:test";
import assert from "node:assert/strict";
import { getPage, snapshot, screenshot, closeBrowser } from "../src/browser.js";

const cdpEndpoint = process.env.BROWSER_CDP_URL?.trim();

test("Obscura CDP integration: isolated context, DOM snapshot and screenshot", {
  skip: !cdpEndpoint ? "Set BROWSER_CDP_URL to an authorized Obscura CDP endpoint" : false
}, async () => {
  try {
    const page = await getPage();
    await page.setContent(`<!doctype html>
      <html><head><title>Obscura compatibility check</title></head>
      <body><main>Obscura CDP integration is connected</main>
      <script>document.title = "JavaScript unexpectedly ran";</script></body></html>`);

    assert.equal(await page.title(), "Obscura compatibility check");
    const result = await snapshot();
    assert.match(result, /Obscura CDP integration is connected/);

    const image = await screenshot();
    assert.equal(image.mimeType, "image/png");
    assert.ok(Buffer.from(image.data, "base64").length > 8, "Screenshot bytes should not be empty");
  } finally {
    // Closing the Playwright connection should leave the Obscura server running.
    await closeBrowser();
  }
});
