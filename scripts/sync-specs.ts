#!/usr/bin/env tsx
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const SPECS_DIR = join(ROOT, "specs");

type Source =
  | { kind: "local"; root: string }
  | { kind: "github"; ref: string };

function parseArgs(): { source: Source; bumpPackage: boolean } {
  const args = process.argv.slice(2);
  let source: Source = { kind: "local", root: resolve(ROOT, "..", "openpx") };
  let bumpPackage = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--from-local" && args[i + 1]) {
      source = { kind: "local", root: resolve(args[++i]!) };
    } else if (a === "--from-github" && args[i + 1]) {
      source = { kind: "github", ref: args[++i]! };
    } else if (a === "--bump-package") {
      bumpPackage = true;
    }
  }
  return { source, bumpPackage };
}

const FILES: { src: string; dst: string }[] = [
  { src: "docs/openpx.openapi.yaml", dst: "openapi.yaml" },
  { src: "docs/openpx.asyncapi.yaml", dst: "asyncapi.yaml" },
  { src: "schema/openpx.schema.json", dst: "schema.json" },
  { src: "docs/llms.txt", dst: "llms.txt" },
];

const SDK_FILES: { src: string; dst: string }[] = [
  { src: "sdks/python/README.md", dst: "sdk-python.md" },
  { src: "sdks/typescript/README.md", dst: "sdk-typescript.md" },
  { src: "sdks/typescript/index.d.ts", dst: "sdk-typescript.d.ts" },
];

const SETUP_FILES: { src: string; dst: string }[] = [
  { src: "docs/setup/kalshi-credentials.mdx", dst: "setup-kalshi.mdx" },
  { src: "docs/setup/polymarket-credentials.mdx", dst: "setup-polymarket.mdx" },
];

async function fetchOne(source: Source, relPath: string): Promise<string> {
  if (source.kind === "local") {
    const full = join(source.root, relPath);
    if (!existsSync(full)) throw new Error(`missing source file: ${full}`);
    return readFileSync(full, "utf8");
  }
  const url = `https://raw.githubusercontent.com/openpx-trade/openpx/${source.ref}/${relPath}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url} -> ${res.status}`);
  return await res.text();
}

function detectOpenpxVersion(openapiYaml: string): string {
  const m = openapiYaml.match(/^\s{2}version:\s*([\d.]+)/m);
  if (!m || !m[1]) throw new Error("could not detect openpx version from openapi spec");
  return m[1];
}

async function main() {
  const { source, bumpPackage } = parseArgs();
  mkdirSync(SPECS_DIR, { recursive: true });

  const fetched: Record<string, string> = {};
  const all = [...FILES, ...SDK_FILES, ...SETUP_FILES];
  for (const f of all) {
    const content = await fetchOne(source, f.src);
    writeFileSync(join(SPECS_DIR, f.dst), content);
    fetched[f.dst] = content;
    console.error(`wrote specs/${f.dst} (${content.length} bytes)`);
  }

  const openapi = fetched["openapi.yaml"]!;
  const version = detectOpenpxVersion(openapi);
  const versionFile = {
    openpx_version: version,
    synced_at: new Date().toISOString(),
    source: source.kind === "local" ? `local:${source.root}` : `github:${source.ref}`,
  };
  writeFileSync(join(SPECS_DIR, "version.json"), JSON.stringify(versionFile, null, 2) + "\n");
  console.error(`wrote specs/version.json -> openpx ${version}`);

  if (bumpPackage) {
    const pkgPath = join(ROOT, "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    if (pkg.version !== version) {
      pkg.version = version;
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
      console.error(`bumped package.json version -> ${version}`);
    } else {
      console.error(`package.json already at ${version}, no bump`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
