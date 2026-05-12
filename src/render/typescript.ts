import { readFileSync } from "node:fs";
import type { MethodInfo } from "../types.js";
import { placeholderFor, snakeToCamel } from "./values.js";

interface TsSignature {
  name: string;
  params: { name: string; optional: boolean; type: string }[];
}

let cachedSignatures: Map<string, TsSignature> | null = null;

export function loadTsSignatures(dtsPath: string): Map<string, TsSignature> {
  if (cachedSignatures) return cachedSignatures;
  const dts = readFileSync(dtsPath, "utf8");
  const sigs = new Map<string, TsSignature>();
  const exchangeBlock = dts.match(/export declare class Exchange\s*\{([\s\S]*?)^\}/m);
  if (!exchangeBlock) {
    cachedSignatures = sigs;
    return sigs;
  }
  const body = exchangeBlock[1]!;
  const methodRe = /^\s+([a-zA-Z][a-zA-Z0-9]*)\(([^)]*)\)\s*:\s*[^;\n]+/gm;
  let m: RegExpExecArray | null;
  while ((m = methodRe.exec(body)) !== null) {
    const name = m[1]!;
    const rawParams = m[2]!.trim();
    const params = rawParams
      ? rawParams.split(/,(?![^<]*>)/).map((p) => parseTsParam(p.trim()))
      : [];
    sigs.set(name, { name, params });
  }
  cachedSignatures = sigs;
  return sigs;
}

function parseTsParam(s: string): { name: string; optional: boolean; type: string } {
  const colonIdx = s.indexOf(":");
  const head = colonIdx >= 0 ? s.slice(0, colonIdx) : s;
  const type = colonIdx >= 0 ? s.slice(colonIdx + 1).trim() : "any";
  const optional = head.endsWith("?");
  const name = head.replace(/\?$/, "").trim();
  return { name, optional, type };
}

export function renderTypeScript(
  method: MethodInfo,
  opts: { exchange?: string; tsSignatures?: Map<string, TsSignature> } = {},
): string {
  const exchange = opts.exchange ?? "kalshi";
  const camel = snakeToCamel(method.operationId);
  const sig = opts.tsSignatures?.get(camel);

  let callArgs = "";
  if (sig) {
    const lastRequiredIdx = lastRequiredParamIndex(sig);
    const argList: string[] = [];
    for (let i = 0; i <= lastRequiredIdx; i++) {
      const p = sig.params[i]!;
      const matchedParam = method.params.find(
        (mp) => mp.name === p.name || snakeToCamel(mp.name) === p.name,
      );
      if (!p.optional && matchedParam) {
        argList.push(placeholderFor(matchedParam, "typescript"));
      } else if (matchedParam && i <= lastRequiredIdx) {
        argList.push(placeholderFor(matchedParam, "typescript"));
      } else {
        argList.push("undefined");
      }
    }
    callArgs = argList.join(", ");
  } else {
    const required = method.params.filter((p) => p.required);
    callArgs = required.map((p) => placeholderFor(p, "typescript")).join(", ");
  }

  const sigComment = sig
    ? `// ${sig.name}(${sig.params
        .map((p) => `${p.name}${p.optional ? "?" : ""}`)
        .join(", ")})`
    : "";

  return `import { Exchange } from "@openpx/sdk";

const exchange = new Exchange("${exchange}"${authBlockTs(exchange)});

${sigComment}
const result = await exchange.${camel}(${callArgs});
console.log(result);
`;
}

function lastRequiredParamIndex(sig: TsSignature): number {
  let last = -1;
  for (let i = 0; i < sig.params.length; i++) {
    if (!sig.params[i]!.optional) last = i;
  }
  return last;
}

function authBlockTs(exchange: string): string {
  if (exchange === "kalshi") {
    return `, {
  api_key_id: process.env.KALSHI_API_KEY_ID,
  private_key_path: "./kalshi-private-key.pem",
}`;
  }
  if (exchange === "polymarket") {
    return `, {
  private_key: process.env.POLYMARKET_PRIVATE_KEY,
  funder: process.env.POLYMARKET_FUNDER,
}`;
  }
  return "";
}
