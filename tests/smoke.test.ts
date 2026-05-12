import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(HERE, "..", "dist", "server.js");

interface JsonRpc {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: { code: number; message: string };
}

async function rpc(frames: object[]): Promise<JsonRpc[]> {
  const child = spawn("node", [SERVER], { stdio: ["pipe", "pipe", "pipe"] });
  let stdout = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (d) => (stdout += d));
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));

  const payload = frames.map((f) => JSON.stringify(f)).join("\n") + "\n";
  child.stdin.write(payload);
  child.stdin.end();

  await new Promise<void>((res) => {
    child.on("close", () => res());
  });

  const lines = stdout.split("\n").filter((l) => l.trim());
  const responses: JsonRpc[] = [];
  for (const line of lines) {
    try {
      responses.push(JSON.parse(line));
    } catch {
      // ignore non-JSON lines
    }
  }
  if (responses.length === 0) {
    throw new Error(`no JSON-RPC responses. stderr:\n${stderr}\nstdout:\n${stdout}`);
  }
  return responses;
}

const initFrame = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "smoke-test", version: "0" },
  },
};

const initialized = { jsonrpc: "2.0", method: "notifications/initialized", params: {} };

test("initialize returns server info with openpx version", async () => {
  const [resp] = await rpc([initFrame, initialized]);
  assert.equal(resp!.id, 1);
  const result = resp!.result as { serverInfo: { name: string; version: string } };
  assert.equal(result.serverInfo.name, "openpx-mcp");
  assert.match(result.serverInfo.version, /^\d+\.\d+\.\d+$/);
});

test("tools/list returns all expected tools", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  ]);
  const list = responses.find((r) => r.id === 2)!;
  const tools = (list.result as { tools: { name: string }[] }).tools.map((t) => t.name);
  for (const expected of [
    "search_methods",
    "get_method",
    "get_type",
    "list_websocket_channels",
    "get_websocket_channel",
    "get_setup_instructions",
    "get_version",
  ]) {
    assert.ok(tools.includes(expected), `missing tool ${expected}; got ${tools.join(",")}`);
  }
});

test("search_methods finds fetch_markets", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "search_methods", arguments: { query: "markets" } },
    },
  ]);
  const r = responses.find((x) => x.id === 3)!;
  const out = r.result as { content: { text: string }[] };
  assert.match(out.content[0]!.text, /fetch_markets/);
});

test("get_method renders TypeScript snippet for fetch_markets", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "get_method",
        arguments: { operation_id: "fetch_markets", language: "typescript" },
      },
    },
  ]);
  const r = responses.find((x) => x.id === 4)!;
  const text = (r.result as { content: { text: string }[] }).content[0]!.text;
  assert.match(text, /import \{ Exchange \} from "@openpx\/sdk"/);
  assert.match(text, /fetchMarkets\(/);
  assert.match(text, /new Exchange\("kalshi"/);
});

test("get_method renders Python snippet for create_order", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "get_method",
        arguments: { operation_id: "create_order", language: "python" },
      },
    },
  ]);
  const r = responses.find((x) => x.id === 5)!;
  const text = (r.result as { content: { text: string }[] }).content[0]!.text;
  assert.match(text, /from openpx import Exchange/);
  assert.match(text, /create_order\(/);
  assert.match(text, /asset_id=/);
});

test("list_websocket_channels returns channels", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "list_websocket_channels", arguments: {} },
    },
  ]);
  const r = responses.find((x) => x.id === 6)!;
  const text = (r.result as { content: { text: string }[] }).content[0]!.text;
  assert.match(text, /orderbook/);
  assert.match(text, /trades/);
});

test("get_type resolves Market", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "get_type", arguments: { name: "Market" } },
    },
  ]);
  const r = responses.find((x) => x.id === 7)!;
  const text = (r.result as { content: { text: string }[] }).content[0]!.text;
  assert.match(text, /# Market/);
});

test("resources/list and resources/read openapi spec", async () => {
  const responses = await rpc([
    initFrame,
    initialized,
    { jsonrpc: "2.0", id: 8, method: "resources/list", params: {} },
    {
      jsonrpc: "2.0",
      id: 9,
      method: "resources/read",
      params: { uri: "openpx://spec/openapi" },
    },
  ]);
  const list = responses.find((x) => x.id === 8)!;
  const uris = (list.result as { resources: { uri: string }[] }).resources.map((r) => r.uri);
  assert.ok(uris.includes("openpx://spec/openapi"));
  const read = responses.find((x) => x.id === 9)!;
  const contents = (read.result as { contents: { text: string }[] }).contents;
  assert.match(contents[0]!.text, /openapi: 3\.1\.0/);
});

test("every operationId is reachable for all three languages", async () => {
  // Drive in one process: list methods via search, then call get_method for each.
  // Build frames upfront.
  const frames: object[] = [initFrame, initialized];
  // Use search_methods with empty query to fetch all
  frames.push({
    jsonrpc: "2.0",
    id: 100,
    method: "tools/call",
    params: { name: "search_methods", arguments: { query: "", limit: 50 } },
  });
  const r1 = await rpc(frames);
  const text = (r1.find((x) => x.id === 100)!.result as { content: { text: string }[] }).content[0]!
    .text;
  const ops = Array.from(text.matchAll(/^- (\w+) \[/gm)).map((m) => m[1]!);
  assert.ok(ops.length >= 19, `expected at least 19 operationIds, got ${ops.length}`);

  const langs: Array<"python" | "typescript" | "rust"> = ["python", "typescript", "rust"];
  let nextId = 200;
  const callFrames: object[] = [initFrame, initialized];
  const ids: { id: number; op: string; lang: string }[] = [];
  for (const op of ops) {
    for (const lang of langs) {
      const id = nextId++;
      ids.push({ id, op, lang });
      callFrames.push({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name: "get_method",
          arguments: { operation_id: op, language: lang },
        },
      });
    }
  }
  const r2 = await rpc(callFrames);
  for (const { id, op, lang } of ids) {
    const resp = r2.find((x) => x.id === id);
    assert.ok(resp, `no response for ${op}/${lang}`);
    assert.ok(!resp!.error, `error for ${op}/${lang}: ${JSON.stringify(resp!.error)}`);
    const out = resp!.result as { isError?: boolean; content: { text: string }[] };
    assert.ok(!out.isError, `tool error for ${op}/${lang}`);
    assert.match(out.content[0]!.text, new RegExp(op.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});
