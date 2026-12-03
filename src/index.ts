import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { openPage, snapshot, screenshot, goBack, closeBrowser } from "./browser.js";

const server = new McpServer({ name: "shared-agent-browser", version: "0.1.0" });

function result(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

server.tool("browser_open", "Open an HTTP(S) website in a read-only browser session.", {
  url: z.string().url()
}, async ({ url }) => result(await openPage(url)));

server.tool("browser_snapshot", "Read the current page title, URL and visible body text.", {},
  async () => result(await snapshot()));

server.tool("browser_screenshot", "Capture the current viewport as a PNG image.", {},
  async () => {
    const shot = await screenshot();
    return { content: [{ type: "image" as const, data: shot.data, mimeType: shot.mimeType }] };
  });

server.tool("browser_back", "Navigate back in the current tab.", {},
  async () => result(await goBack()));

server.tool("browser_close", "Close this browser process/session.", {},
  async () => result(await closeBrowser()));

const transport = new StdioServerTransport();
await server.connect(transport);
