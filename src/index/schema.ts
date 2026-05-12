import { readFileSync } from "node:fs";

interface JsonSchemaDoc {
  $defs?: Record<string, unknown>;
  definitions?: Record<string, unknown>;
  [k: string]: unknown;
}

export class SchemaIndex {
  readonly raw: string;
  private readonly doc: JsonSchemaDoc;
  private readonly defs: Record<string, unknown>;

  constructor(rawJson: string) {
    this.raw = rawJson;
    this.doc = JSON.parse(rawJson) as JsonSchemaDoc;
    this.defs = (this.doc.$defs ?? this.doc.definitions ?? {}) as Record<string, unknown>;
  }

  static fromFile(path: string): SchemaIndex {
    return new SchemaIndex(readFileSync(path, "utf8"));
  }

  list(): string[] {
    return Object.keys(this.defs);
  }

  get(name: string): unknown | undefined {
    return this.defs[name];
  }

  resolveWithRefs(name: string, depth = 1): { schema: unknown; refs: Record<string, unknown> } | undefined {
    const root = this.defs[name];
    if (!root) return undefined;
    const refs: Record<string, unknown> = {};
    const visited = new Set<string>([name]);
    const walk = (node: unknown, currentDepth: number) => {
      if (currentDepth < 0 || node == null || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item, currentDepth);
        return;
      }
      for (const [k, v] of Object.entries(node)) {
        if (k === "$ref" && typeof v === "string") {
          const refName = v.split("/").pop();
          if (refName && !visited.has(refName) && this.defs[refName]) {
            visited.add(refName);
            refs[refName] = this.defs[refName];
            walk(this.defs[refName], currentDepth - 1);
          }
        } else {
          walk(v, currentDepth);
        }
      }
    };
    walk(root, depth);
    return { schema: root, refs };
  }
}
