import { chromium, Browser, BrowserContext, Page } from "playwright-core";
import { validateUrl } from "./policy.js";

let browser: Browser | undefined;
let context: BrowserContext | undefined;
let page: Page | undefined;

async function installReadOnlyGuards(ctx: BrowserContext): Promise<void> {
  await ctx.route("**/*", async route => {
    const request = route.request();
    const method = request.method().toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      await route.abort("blockedbyclient");
      return;
    }
    try {
      validateUrl(request.url());
      await route.continue();
    } catch {
      await route.abort("blockedbyclient");
    }
  });
}

export async function getPage(): Promise<Page> {
  if (!browser) {
    const cdp = process.env.BROWSER_CDP_URL?.trim();
    if (cdp) {
      browser = await chromium.connectOverCDP(cdp);
    } else {
      browser = await chromium.launch({ headless: process.env.BROWSER_HEADLESS !== "false" });
    }
  }

  // Never reuse an existing CDP/default profile. Create a fresh isolated context
  // with script execution and service workers disabled.
  if (!context) {
    context = await browser.newContext({
      acceptDownloads: false,
      javaScriptEnabled: false,
      serviceWorkers: "block"
    });
    await installReadOnlyGuards(context);
  }

  if (!page || page.isClosed()) page = await context.newPage();
  return page;
}

export async function openPage(raw: string): Promise<string> {
  const url = validateUrl(raw);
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
  if (context) await context.close().catch(() => undefined);
  if (browser) await browser.close().catch(() => undefined);
  browser = undefined; context = undefined; page = undefined;
  return "Browser session closed.";
}
