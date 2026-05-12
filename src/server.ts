#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadState } from "./state.js";
import { registerTools } from "./tools/register.js";
import { registerResources } from "./resources/register.js";
import { registerPrompts } from "./prompts/register.js";

async function main() {
  const state = loadState();
  const server = new McpServer(
    {
      name: "openpx-mcp",
      version: state.version.openpx_version,
    },
    {
      instructions: `MCP server for the openpx prediction-markets SDK (https://github.com/openpx-trade/openpx).

openpx is an in-process Rust library with auto-generated Python and TypeScript SDKs (and direct Rust crates). It exposes a unified Exchange API across Kalshi and Polymarket. This server's tools and resources help you write idiomatic openpx integration code in any of the three languages.

Workflow:
1. search_methods to find what's available (filter by tag if you know one).
2. get_method to get the signature and a runnable snippet in the language you need.
3. get_type to inspect return shapes (Market, Order, Orderbook, etc.).
4. list_websocket_channels / get_websocket_channel for streaming APIs.
5. get_setup_instructions before constructing an Exchange.

Resources (openpx://...) hold the full specs if you need to scan them yourself. get_version returns the openpx version this MCP was built against (currently ${state.version.openpx_version}).`,
    },
  );

  registerTools(server);
  registerResources(server);
  registerPrompts(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("openpx-mcp fatal:", err);
  process.exit(1);
});
