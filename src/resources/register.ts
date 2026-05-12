import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { loadState } from "../state.js";

export function registerResources(server: McpServer): void {
  const state = loadState();

  const text = (uri: string, mime: string, t: string) => ({
    contents: [{ uri, mimeType: mime, text: t }],
  });

  server.registerResource(
    "openapi-spec",
    "openpx://spec/openapi",
    {
      title: "openpx OpenAPI spec (YAML)",
      description:
        "Full OpenAPI 3.1 spec for the openpx unified API. The library is in-process — this is documentation, not a callable REST surface.",
      mimeType: "application/yaml",
    },
    async () => text("openpx://spec/openapi", "application/yaml", state.openapi.raw),
  );

  server.registerResource(
    "asyncapi-spec",
    "openpx://spec/asyncapi",
    {
      title: "openpx AsyncAPI spec (YAML)",
      description: "Full AsyncAPI 3.0 spec — websocket channels and message shapes.",
      mimeType: "application/yaml",
    },
    async () => text("openpx://spec/asyncapi", "application/yaml", state.asyncapi.raw),
  );

  server.registerResource(
    "json-schema",
    "openpx://schema/types",
    {
      title: "openpx unified JSON Schema",
      description:
        "Single source of truth for resource types: Market, Order, Position, Fill, Orderbook, Event, Series, etc.",
      mimeType: "application/json",
    },
    async () => text("openpx://schema/types", "application/json", state.schema.raw),
  );

  server.registerResource(
    "llms-txt",
    "openpx://docs/llms.txt",
    {
      title: "openpx docs index for LLMs",
      description: "Mintlify-generated llms.txt index of the openpx documentation site.",
      mimeType: "text/plain",
    },
    async () => text("openpx://docs/llms.txt", "text/plain", state.llmsTxt),
  );

  server.registerResource(
    "sdk-python",
    "openpx://sdk/python/readme",
    {
      title: "openpx Python SDK README",
      description: "Quickstart, install, auth, and usage for the Python `openpx` package.",
      mimeType: "text/markdown",
    },
    async () => text("openpx://sdk/python/readme", "text/markdown", state.sdkPython),
  );

  server.registerResource(
    "sdk-typescript",
    "openpx://sdk/typescript/readme",
    {
      title: "openpx TypeScript SDK README",
      description: "Quickstart, install, auth, and usage for the `@openpx/sdk` npm package.",
      mimeType: "text/markdown",
    },
    async () => text("openpx://sdk/typescript/readme", "text/markdown", state.sdkTypescript),
  );

  server.registerResource(
    "sdk-typescript-types",
    "openpx://sdk/typescript/types",
    {
      title: "openpx TypeScript SDK type declarations",
      description:
        "The actual NAPI-generated index.d.ts. Authoritative for argument order on TS methods.",
      mimeType: "text/x-typescript",
    },
    async () =>
      text("openpx://sdk/typescript/types", "text/x-typescript", state.sdkTypescriptDts),
  );

  server.registerResource(
    "setup-kalshi",
    "openpx://setup/kalshi",
    {
      title: "Kalshi credentials setup",
      description: "How to obtain and configure Kalshi API credentials.",
      mimeType: "text/markdown",
    },
    async () => text("openpx://setup/kalshi", "text/markdown", state.setupKalshi),
  );

  server.registerResource(
    "setup-polymarket",
    "openpx://setup/polymarket",
    {
      title: "Polymarket credentials setup",
      description: "How to obtain and configure Polymarket credentials (EOA, Safe, derived API keys).",
      mimeType: "text/markdown",
    },
    async () => text("openpx://setup/polymarket", "text/markdown", state.setupPolymarket),
  );
}
