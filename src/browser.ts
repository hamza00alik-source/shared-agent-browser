import { chromium, Browser, BrowserContext, Page } from "playwright-core";
import { validateResolvedUrl } from "./policy.js";

let browser: Browser | undefined;
let context: BrowserContext | undefined;
let page: Page | undefined;
let pageSession: import("playwright-core").CDPSession | undefined;

async function installReadOnlyGuards(ctx: BrowserContext): Promise<void> {
  await ctx.route("**/*", async route => {
    const request = route.request();
    const method = request.method().toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      await route.abort("blockedbyclient");
      return;
    }
    try {
      await validateResolvedUrl(request.url());
      await route.continue();
    } catch {
      await route.abort("blockedbyclient");
    }
  });

  // WebSockets are not covered by the HTTP route handler.
  await ctx.routeWebSocket("**/*", socket => socket.close());
}

export async function getPage(): Promise<Page> {
  if (!browser) {
    const cdp = process.env.BROWSER_CDP_URL?.trim();
    if (cdp) {
      const token = process.env.OBSCURA_CDP_TOKEN?.trim();
      browser = await chromium.connectOverCDP(cdp, token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : undefined);
    }
    else browser = await chromium.launch({ headless: process.env.BROWSER_HEADLESS !== "false" });
  }

  try {
    if (!context) {
      const freshContext = await browser.newContext({
        acceptDownloads: false,
        javaScriptEnabled: false,
        serviceWorkers: "block"
      });
      await installReadOnlyGuards(freshContext);
      context = freshContext;
    }

    if (!page || page.isClosed()) {
      page = await context.newPage();
      // Some CDP-compatible engines do not honor Playwright's context option.
      // Enforce the policy at the page target and fail closed if unsupported.
      pageSession = await context.newCDPSession(page);
      await pageSession.send("Emulation.setScriptExecutionDisabled", { value: true });

      // CDP-compatible engines may acknowledge the command without enforcing it.
      // Probe actual page behavior and refuse to expose a browser if scripts run.
      await page.setContent(`<!doctype html><title>script-policy-probe</title>
        <script>document.title = "script-policy-violated";</script>`);
      if (await page.title() !== "script-policy-probe") {
        throw new Error("Browser engine failed the JavaScript-disabled policy probe; session refused");
      }
    }
    return page;
  } catch (error) {
    if (pageSession) await pageSession.detach().catch(() => undefined);
    if (context) await context.close().catch(() => undefined);
    if (browser) await browser.close().catch(() => undefined);
    browser = undefined;
    context = undefined;
    page = undefined;
    pageSession = undefined;
    throw error;
  }
}

export async function openPage(raw: string): Promise<string> {
  const url = await validateResolvedUrl(raw);
  const p = await getPage();
  await p.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 30000 });
  return `Opened ${p.url()}\nTitle: ${await p.title()}`;
}

export async function snapshot(): Promise<string> {
  const p = await getPage();
  const title = await p.title().catch(() => "");
  const url = p.url();
  const body = await p.locator("body").innerText({ timeout: 10000 }).catch(() => "");
  return `URL: ${url}\nTITLE: ${title}\n\n${body.slice(0, 18000)}`;
}

export async function screenshot(): Promise<{ data: string; mimeType: string }> {
  const p = await getPage();
  const bytes = await p.screenshot({ fullPage: false, type: "png" });
  return { data: bytes.toString("base64"), mimeType: "image/png" };
}

export async function goBack(): Promise<string> {
  const p = await getPage();
  await p.goBack({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null);
  return `Current URL: ${p.url()}`;
}

export async function closeBrowser(): Promise<string> {
  if (pageSession) await pageSession.detach().catch(() => undefined);
  if (context) await context.close().catch(() => undefined);
  if (browser) await browser.close().catch(() => undefined);
  browser = undefined; context = undefined; page = undefined; pageSession = undefined;
  return "Browser session closed.";
}
