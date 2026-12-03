import { chromium, Browser, BrowserContext, Page } from "playwright-core";
import { validateResolvedUrl } from "./policy.js";

let browser: Browser | undefined;
let context: BrowserContext | undefined;
let page: Page | undefined;
let pageSession: import("playwright-core").CDPSession | undefined;

let operationQueue: Promise<void> = Promise.resolve();

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = operationQueue.then(operation, operation);
  operationQueue = result.then(() => undefined, () => undefined);
  return result;
}

function javascriptEnabled(): boolean {
  return process.env.BROWSER_JAVASCRIPT_ENABLED?.trim().toLowerCase() === "true";
}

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
  await ctx.routeWebSocket("**/*", socket => socket.close());
}

async function ensurePage(): Promise<Page> {
  if (!browser) {
    const cdp = process.env.BROWSER_CDP_URL?.trim();
    if (cdp) {
      const token = process.env.OBSCURA_CDP_TOKEN?.trim();
      browser = await chromium.connectOverCDP(cdp, token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : undefined);
    } else {
      browser = await chromium.launch({ headless: process.env.BROWSER_HEADLESS !== "false" });
    }
  }

  try {
    if (!context) {
      context = await browser.newContext({
        acceptDownloads: false,
        javaScriptEnabled: javascriptEnabled(),
        serviceWorkers: "block"
      });
      await installReadOnlyGuards(context);
    }

    if (!page || page.isClosed()) {
      page = await context.newPage();
      pageSession = await context.newCDPSession(page);
      await pageSession.send("Emulation.setScriptExecutionDisabled", {
        value: !javascriptEnabled()
      });

      // Keep the strict runtime check in hardened mode. JavaScript-enabled mode
      // is opt-in for trusted, authorized sites and still retains network guards.
      if (!javascriptEnabled()) {
        await page.setContent(`<!doctype html><title>script-policy-probe</title>
          <script>document.title = "script-policy-violated";</script>`);
        if (await page.title() !== "script-policy-probe") {
          throw new Error("Browser engine failed the JavaScript-disabled policy probe; session refused");
        }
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

export function getPage(): Promise<Page> {
  return serialize(ensurePage);
}

export function openPage(raw: string): Promise<string> {
  return serialize(async () => {
    const url = await validateResolvedUrl(raw);
    const p = await ensurePage();
    await p.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 30000 });
    return `Opened ${p.url()}\\nTitle: ${await p.title()}`;
  });
}

export function snapshot(): Promise<string> {
  return serialize(async () => {
    const p = await ensurePage();
    const title = await p.title().catch(() => "");
    const url = p.url();
    const body = await p.locator("body").innerText({ timeout: 10000 }).catch(() => "");
    return `URL: ${url}\\nTITLE: ${title}\\n\\n${body.slice(0, 18000)}`;
  });
}

export function screenshot(): Promise<{ data: string; mimeType: string }> {
  return serialize(async () => {
    const p = await ensurePage();
    const bytes = await p.screenshot({ fullPage: false, type: "png" });
    return { data: bytes.toString("base64"), mimeType: "image/png" };
  });
}

export function goBack(): Promise<string> {
  return serialize(async () => {
    const p = await ensurePage();
    await p.goBack({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null);
    return `Current URL: ${p.url()}`;
  });
}

export function closeBrowser(): Promise<string> {
  return serialize(async () => {
    if (pageSession) await pageSession.detach().catch(() => undefined);
    if (context) await context.close().catch(() => undefined);
    if (browser) await browser.close().catch(() => undefined);
    browser = undefined;
    context = undefined;
    page = undefined;
    pageSession = undefined;
    return "Browser session closed.";
  });
}
