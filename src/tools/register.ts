import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { join } from "node:path";
import { loadState } from "../state.js";
import { renderPython } from "../render/python.js";
import { renderTypeScript, loadTsSignatures } from "../render/typescript.js";
import { renderRust } from "../render/rust.js";
import { snakeToCamel } from "../render/values.js";

export function registerTools(server: McpServer): void {
  const state = loadState();

  server.registerTool(
    "search_methods",
    {
      title: "Search openpx SDK methods",
      description:
        "Fuzzy search across openpx SDK method names, summaries, descriptions, and tags. Returns a ranked list of matching methods with their tag and one-line summary. Use this first to discover what methods exist before calling get_method.",
      inputSchema: {
        query: z.string().describe("Free-text query, e.g. 'orderbook', 'cancel order', 'fills'"),
        tag: z
          .string()
          .optional()
          .describe(
            "Optional tag filter: Markets, Orders, Positions, Balance, Orderbook, Trades, Fills, Server",
          ),
        limit: z.number().int().min(1).max(50).default(20).describe("Max results"),
      },
    },
    async ({ query, tag, limit }) => {
      const results = state.search.search(query, tag).slice(0, limit);
      const lines = results.map(
        (m) => `- ${m.operationId} [${m.tag}] — ${m.summary}`,
      );
      return {
        content: [
          {
            type: "text" as const,
            text: results.length
              ? `${results.length} methods matching ${JSON.stringify(query)}${tag ? ` in ${tag}` : ""}:\n\n${lines.join("\n")}`
              : `No methods matched ${JSON.stringify(query)}.`,
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_method",
    {
      title: "Get openpx SDK method details + code snippet",
      description:
        "Return the full signature, parameters (with types and descriptions), return type, and a runnable code snippet in the requested language for one openpx SDK method. The OpenAPI doc shapes methods as REST for documentation only — openpx is an in-process library; the snippet calls it as such.",
      inputSchema: {
        operation_id: z
          .string()
          .describe("snake_case operationId, e.g. 'fetch_markets', 'create_order'"),
        language: z
          .enum(["python", "typescript", "rust"])
          .describe("Target SDK language"),
        exchange: z
          .enum(["kalshi", "polymarket"])
          .default("kalshi")
          .describe("Which exchange the snippet should connect to"),
      },
    },
    async ({ operation_id, language, exchange }) => {
      const method = state.openapi.get(operation_id);
      if (!method) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Unknown operationId '${operation_id}'. Use search_methods to discover valid ids.`,
            },
          ],
        };
      }
      const tsSigs = loadTsSignatures(join(state.specsDir, "sdk-typescript.d.ts"));
      const snippet =
        language === "python"
          ? renderPython(method, { exchange })
          : language === "typescript"
            ? renderTypeScript(method, { exchange, tsSignatures: tsSigs })
            : renderRust(method, { exchange });

      const tsName = snakeToCamel(method.operationId);
      const callableName =
        language === "typescript" ? `Exchange.${tsName}` : `Exchange.${method.operationId}`;

      const paramLines = method.params.map((p) => {
        const enums = p.enumValues?.length ? ` enum: ${p.enumValues.join("|")}` : "";
        const def = p.defaultValue !== undefined ? ` default: ${JSON.stringify(p.defaultValue)}` : "";
        return `  - ${p.name}${p.required ? " (required)" : ""}: ${p.type}${enums}${def}${p.description ? ` — ${p.description}` : ""}`;
      });

      const returnLine = method.responseTypeRef ? `Returns: ${method.responseTypeRef}` : "";

      const text = [
        `# ${method.operationId} — ${method.summary}`,
        ``,
        `Tag: ${method.tag}`,
        `Callable: ${callableName}`,
        method.description ? `\n${method.description}` : "",
        paramLines.length ? `\nParameters:\n${paramLines.join("\n")}` : "\nParameters: (none)",
        returnLine ? `\n${returnLine}` : "",
        ``,
        `## ${language} snippet`,
        "```" + (language === "typescript" ? "ts" : language),
        snippet.trim(),
        "```",
      ]
        .filter(Boolean)
        .join("\n");

      return { content: [{ type: "text" as const, text }] };
    },
  );

  server.registerTool(
    "get_type",
    {
      title: "Get openpx type definition",
      description:
        "Resolve a type name from the openpx unified JSON Schema (Market, Order, Orderbook, Fill, Position, etc.) and return its schema with directly referenced sub-types inlined.",
      inputSchema: {
        name: z.string().describe("Type name, e.g. 'Market', 'Order', 'Orderbook'"),
      },
    },
    async ({ name }) => {
      const result = state.schema.resolveWithRefs(name, 2);
      if (!result) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Unknown type '${name}'. Available: ${state.schema.list().slice(0, 50).join(", ")}…`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text" as const,
            text: `# ${name}\n\n\`\`\`json\n${JSON.stringify(result.schema, null, 2)}\n\`\`\`\n\n## Referenced types\n\n\`\`\`json\n${JSON.stringify(result.refs, null, 2)}\n\`\`\``,
          },
        ],
      };
    },
  );

  server.registerTool(
    "list_websocket_channels",
    {
      title: "List openpx WebSocket channels",
      description:
        "List all WebSocket channels (orderbook, trades, fills, crypto, sports, etc.) with their address, title, and message types.",
      inputSchema: {},
    },
    async () => {
      const channels = state.asyncapi.list();
      const lines = channels.map(
        (c) =>
          `- ${c.name} (${c.address}) — ${c.title}\n    messages: ${c.messages.map((m) => m.name).join(", ")}`,
      );
      return {
        content: [
          {
            type: "text" as const,
            text: `${channels.length} channels:\n\n${lines.join("\n")}`,
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_websocket_channel",
    {
      title: "Get openpx WebSocket channel detail",
      description:
        "Return the full description, address, message types, and a code snippet for subscribing to one channel via the openpx SDK.",
      inputSchema: {
        name: z
          .string()
          .describe("Channel name, e.g. 'orderbook', 'trades', 'fills', 'crypto', 'sports'"),
        language: z.enum(["python", "typescript", "rust"]).default("typescript"),
      },
    },
    async ({ name, language }) => {
      const ch = state.asyncapi.get(name);
      if (!ch) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Unknown channel '${name}'. Available: ${state.asyncapi.list().map((c) => c.name).join(", ")}.`,
            },
          ],
        };
      }
      const snippet = renderWsSnippet(name, language);
      const messageLines = ch.messages.map(
        (m) => `  - ${m.name}${m.summary ? ` — ${m.summary}` : ""}`,
      );
      const text = [
        `# ${name} channel — ${ch.title}`,
        ``,
        `Address: ${ch.address}`,
        ch.description ? `\n${ch.description}` : "",
        `\nMessages:\n${messageLines.join("\n")}`,
        ``,
        `## ${language} snippet`,
        "```" + (language === "typescript" ? "ts" : language),
        snippet.trim(),
        "```",
      ]
        .filter(Boolean)
        .join("\n");
      return { content: [{ type: "text" as const, text }] };
    },
  );

  server.registerTool(
    "get_setup_instructions",
    {
      title: "Get exchange auth/setup instructions",
      description:
        "Return the credential and setup guidance for one supported exchange (kalshi or polymarket), including required env vars and a minimal Exchange-construction snippet for the chosen language.",
      inputSchema: {
        exchange: z.enum(["kalshi", "polymarket"]),
        language: z.enum(["python", "typescript", "rust"]).default("python"),
      },
    },
    async ({ exchange, language }) => {
      const md = exchange === "kalshi" ? state.setupKalshi : state.setupPolymarket;
      const snippet =
        language === "python"
          ? `from openpx import Exchange\nimport os\nexchange = Exchange("${exchange}", {${exchange === "kalshi" ? '\n    "api_key_id": os.environ["KALSHI_API_KEY_ID"],\n    "private_key_path": "./kalshi-private-key.pem",' : '\n    "private_key": os.environ["POLYMARKET_PRIVATE_KEY"],\n    "funder": os.environ.get("POLYMARKET_FUNDER"),'}\n})`
          : language === "typescript"
            ? `import { Exchange } from "@openpx/sdk";\nconst exchange = new Exchange("${exchange}", {${exchange === "kalshi" ? "\n  api_key_id: process.env.KALSHI_API_KEY_ID,\n  private_key_path: \"./kalshi-private-key.pem\"," : "\n  private_key: process.env.POLYMARKET_PRIVATE_KEY,\n  funder: process.env.POLYMARKET_FUNDER,"}\n});`
            : `// Rust uses the per-exchange crate constructor:\n// ${exchange === "kalshi" ? "px_exchange_kalshi::Kalshi" : "px_exchange_polymarket::Polymarket"}::new(...)?`;
      return {
        content: [
          {
            type: "text" as const,
            text: `# ${exchange} setup\n\n${md}\n\n## Minimal ${language} setup\n\n\`\`\`${language === "typescript" ? "ts" : language}\n${snippet}\n\`\`\``,
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_version",
    {
      title: "Get bundled openpx version",
      description:
        "Return the openpx library version this MCP server was built against, plus the sync timestamp. Use this to detect drift between the agent's understanding and the user's installed openpx.",
      inputSchema: {},
    },
    async () => {
      return {
        content: [
          {
            type: "text" as const,
            text: `openpx version: ${state.version.openpx_version}\nsynced_at: ${state.version.synced_at}\nsource: ${state.version.source}`,
          },
        ],
      };
    },
  );
}

function renderWsSnippet(channel: string, language: "python" | "typescript" | "rust"): string {
  if (language === "typescript") {
    return `import { Exchange } from "@openpx/sdk";

const exchange = new Exchange("kalshi", {
  api_key_id: process.env.KALSHI_API_KEY_ID,
  private_key_path: "./kalshi-private-key.pem",
});

const ws = exchange.websocket();
await ws.connect();
await ws.subscribe("<market_ticker>");

await ws.onUpdate((err, update) => {
  if (err) return console.error(err);
  // ${channel} channel multiplexes Snapshot/Delta/Trade/Fill messages on \`update.kind\`
  console.log(update);
});

await ws.onSessionEvent((err, ev) => {
  if (err) return console.error(err);
  console.log("session:", ev);
});`;
  }
  if (language === "python") {
    return `from openpx import Exchange

exchange = Exchange("kalshi", {
    "api_key_id": os.environ["KALSHI_API_KEY_ID"],
    "private_key_path": "./kalshi-private-key.pem",
})

ws = exchange.websocket()
ws.connect()
ws.subscribe("<market_ticker>")

# ${channel} channel multiplexes message kinds; inspect \`update["kind"]\`
for update in ws.updates():
    print(update)`;
  }
  return `// Rust: drive the WebSocket via the px-core trait + your exchange crate.
// See engine/core/src/ws/ in the openpx repo for the canonical pattern;
// the AsyncAPI doc enumerates message shapes for the ${channel} channel.`;
}
