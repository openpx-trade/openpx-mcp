import type { ParamInfo } from "../types.js";

export function placeholderFor(param: ParamInfo, language: "python" | "typescript" | "rust"): string {
  if (param.enumValues && param.enumValues.length) {
    const v = param.enumValues[0];
    return language === "python" ? `"${v}"` : `"${v}"`;
  }
  if (param.defaultValue !== undefined && typeof param.defaultValue !== "object") {
    return literal(param.defaultValue, language);
  }
  const t = param.type;
  if (t.endsWith("[]")) {
    const inner = t.slice(0, -2);
    const el = inner === "string" ? `"${param.name}_value"` : "0";
    return `[${el}]`;
  }
  if (t === "string") {
    if (/ticker|asset_id|order_id|cursor|series|event/i.test(param.name)) {
      return language === "rust" ? `"<${param.name}>"` : `"<${param.name}>"`;
    }
    return `"<${param.name}>"`;
  }
  if (t === "integer" || t === "number" || t === "double") {
    if (param.name === "limit") return language === "rust" ? "100" : "100";
    if (param.name === "size") return "100.0";
    if (param.name === "price") return "0.5";
    return "0";
  }
  if (t === "boolean") return language === "python" ? "True" : "true";
  return language === "python" ? "None" : "null";
}

export function literal(v: unknown, language: "python" | "typescript" | "rust"): string {
  if (v === null) return language === "python" ? "None" : "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "boolean") return language === "python" ? (v ? "True" : "False") : String(v);
  return String(v);
}

export function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}
