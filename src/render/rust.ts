import type { MethodInfo } from "../types.js";
import { placeholderFor } from "./values.js";

export function renderRust(method: MethodInfo, opts: { exchange?: string } = {}): string {
  const exchange = opts.exchange ?? "kalshi";
  const required = method.params.filter((p) => p.required);

  const callBody = (() => {
    if (method.requestBodyTypeRef) {
      const fields = required
        .map((p) => `        ${p.name}: ${placeholderFor(p, "rust")},`)
        .join("\n");
      return `let req = ${method.requestBodyTypeRef} {
${fields}
        ..Default::default()
    };
    let result = exchange.${method.operationId}(req).await?;`;
    }
    const args = required.map((p) => placeholderFor(p, "rust")).join(", ");
    return `let result = exchange.${method.operationId}(${args}).await?;`;
  })();

  const exchangeImport = exchange === "polymarket"
    ? "px_exchange_polymarket::Polymarket"
    : "px_exchange_kalshi::Kalshi";
  const exchangeCtor = exchange === "polymarket" ? "Polymarket::new(...)" : "Kalshi::new(...)";

  return `use px_core::Exchange;
use ${exchangeImport};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let exchange = ${exchangeCtor}?;
    ${callBody}
    println!("{:?}", result);
    Ok(())
}
`;
}
