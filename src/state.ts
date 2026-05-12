import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { OpenApiIndex } from "./index/openapi.js";
import { AsyncApiIndex } from "./index/asyncapi.js";
import { SchemaIndex } from "./index/schema.js";
import { MethodSearch } from "./index/search.js";

interface VersionFile {
  openpx_version: string;
  synced_at: string;
  source: string;
}

export interface ServerState {
  specsDir: string;
  version: VersionFile;
  openapi: OpenApiIndex;
  asyncapi: AsyncApiIndex;
  schema: SchemaIndex;
  search: MethodSearch;
  llmsTxt: string;
  sdkPython: string;
  sdkTypescript: string;
  sdkTypescriptDts: string;
  setupKalshi: string;
  setupPolymarket: string;
}

let cached: ServerState | null = null;

export function loadState(): ServerState {
  if (cached) return cached;
  const here = dirname(fileURLToPath(import.meta.url));
  const specsDir = resolve(here, "..", "specs");
  const version = JSON.parse(
    readFileSync(join(specsDir, "version.json"), "utf8"),
  ) as VersionFile;
  const openapi = OpenApiIndex.fromFile(join(specsDir, "openapi.yaml"));
  const asyncapi = AsyncApiIndex.fromFile(join(specsDir, "asyncapi.yaml"));
  const schema = SchemaIndex.fromFile(join(specsDir, "schema.json"));
  const search = new MethodSearch(openapi.list());
  cached = {
    specsDir,
    version,
    openapi,
    asyncapi,
    schema,
    search,
    llmsTxt: readFileSync(join(specsDir, "llms.txt"), "utf8"),
    sdkPython: readFileSync(join(specsDir, "sdk-python.md"), "utf8"),
    sdkTypescript: readFileSync(join(specsDir, "sdk-typescript.md"), "utf8"),
    sdkTypescriptDts: readFileSync(join(specsDir, "sdk-typescript.d.ts"), "utf8"),
    setupKalshi: readFileSync(join(specsDir, "setup-kalshi.mdx"), "utf8"),
    setupPolymarket: readFileSync(join(specsDir, "setup-polymarket.mdx"), "utf8"),
  };
  return cached;
}
