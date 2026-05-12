import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "bootstrap_openpx_client",
    {
      title: "Bootstrap an openpx client",
      description:
        "Generate a starter prompt the agent should follow to scaffold a fresh openpx client in the chosen language and exchange.",
      argsSchema: {
        language: z.enum(["python", "typescript", "rust"]),
        exchange: z.enum(["kalshi", "polymarket"]),
      },
    },
    async ({ language, exchange }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Scaffold a fresh ${language} project that uses the openpx SDK to talk to ${exchange}.

Steps:
1. Call get_setup_instructions(exchange="${exchange}", language="${language}") to learn the env vars and credential setup.
2. Call search_methods("market") and pick fetch_markets, then call get_method(operation_id="fetch_markets", language="${language}", exchange="${exchange}") to get a runnable snippet.
3. Produce: a) install command, b) .env template, c) a single source file that constructs the Exchange and calls fetch_markets, d) instructions for running it.

Use the tools, do not guess method names or argument order.`,
          },
        },
      ],
    }),
  );
}
