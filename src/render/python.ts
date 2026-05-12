import type { MethodInfo } from "../types.js";
import { placeholderFor } from "./values.js";

export function renderPython(method: MethodInfo, opts: { exchange?: string } = {}): string {
  const exchange = opts.exchange ?? "kalshi";
  const required = method.params.filter((p) => p.required);
  const optional = method.params.filter((p) => !p.required);

  const args: string[] = [];
  for (const p of required) {
    args.push(`${p.name}=${placeholderFor(p, "python")}`);
  }
  const optionalShown = optional.slice(0, 2);
  for (const p of optionalShown) {
    args.push(`${p.name}=${placeholderFor(p, "python")}`);
  }

  const argStr = args.length === 0 ? "" : `\n    ${args.join(",\n    ")},\n`;

  const optionalHint = optional.length > optionalShown.length
    ? `# Optional params not shown: ${optional.slice(optionalShown.length).map((p) => p.name).join(", ")}\n`
    : "";

  return `from openpx import Exchange

exchange = Exchange("${exchange}"${authBlockPython(exchange)})

${optionalHint}result = exchange.${method.operationId}(${argStr})
print(result)
`;
}

function authBlockPython(exchange: string): string {
  if (exchange === "kalshi") {
    return `, {
    "api_key_id": os.environ["KALSHI_API_KEY_ID"],
    "private_key_path": "./kalshi-private-key.pem",
}`;
  }
  if (exchange === "polymarket") {
    return `, {
    "private_key": os.environ["POLYMARKET_PRIVATE_KEY"],
    "funder": os.environ.get("POLYMARKET_FUNDER"),
}`;
  }
  return "";
}
