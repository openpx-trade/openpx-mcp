import { readFileSync } from "node:fs";
import yaml from "js-yaml";
import type { MethodInfo, ParamInfo } from "../types.js";

interface OpenApiDoc {
  info: { version: string; title: string; description?: string };
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: { schemas?: Record<string, OpenApiSchema> };
}

interface OpenApiOperation {
  operationId?: string;
  tags?: string[];
  summary?: string;
  description?: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content?: Record<string, { schema?: OpenApiSchema }>;
  };
  responses?: Record<string, { content?: Record<string, { schema?: OpenApiSchema }> }>;
}

interface OpenApiParameter {
  name: string;
  required?: boolean;
  schema?: OpenApiSchema;
  description?: string;
}

export interface OpenApiSchema {
  type?: string | string[];
  format?: string;
  items?: OpenApiSchema;
  $ref?: string;
  allOf?: OpenApiSchema[];
  oneOf?: OpenApiSchema[];
  enum?: unknown[];
  default?: unknown;
  description?: string;
  properties?: Record<string, OpenApiSchema>;
  required?: string[];
  title?: string;
  nullable?: boolean;
}

export class OpenApiIndex {
  readonly version: string;
  readonly title: string;
  readonly description: string;
  readonly raw: string;
  private readonly doc: OpenApiDoc;
  private readonly byOperationId = new Map<string, MethodInfo>();
  private readonly methodList: MethodInfo[] = [];

  constructor(rawYaml: string) {
    this.raw = rawYaml;
    const parsed = yaml.load(rawYaml) as OpenApiDoc;
    this.doc = parsed;
    this.version = parsed.info?.version ?? "unknown";
    this.title = parsed.info?.title ?? "OpenPX";
    this.description = parsed.info?.description ?? "";

    for (const [path, item] of Object.entries(parsed.paths ?? {})) {
      for (const [httpMethod, op] of Object.entries(item)) {
        if (!op || typeof op !== "object" || !("operationId" in op)) continue;
        const operationId = op.operationId;
        if (!operationId) continue;
        const params = this.extractParams(op);
        const info: MethodInfo = {
          operationId,
          tag: op.tags?.[0] ?? "",
          summary: op.summary ?? operationId,
          description: op.description ?? op.summary ?? "",
          params,
          responseTypeRef: refName(
            op.responses?.["200"]?.content?.["application/json"]?.schema,
          ),
          requestBodyTypeRef: refName(
            op.requestBody?.content?.["application/json"]?.schema,
          ),
          httpMethod: httpMethod.toUpperCase(),
          httpPath: path,
        };
        this.byOperationId.set(operationId, info);
        this.methodList.push(info);
      }
    }
  }

  static fromFile(path: string): OpenApiIndex {
    return new OpenApiIndex(readFileSync(path, "utf8"));
  }

  list(): MethodInfo[] {
    return this.methodList;
  }

  get(operationId: string): MethodInfo | undefined {
    return this.byOperationId.get(operationId);
  }

  schema(name: string): OpenApiSchema | undefined {
    return this.doc.components?.schemas?.[name];
  }

  schemas(): Record<string, OpenApiSchema> {
    return this.doc.components?.schemas ?? {};
  }

  private extractParams(op: OpenApiOperation): ParamInfo[] {
    const params: ParamInfo[] = [];
    for (const p of op.parameters ?? []) {
      params.push(this.parameterToInfo(p));
    }
    const bodySchema = op.requestBody?.content?.["application/json"]?.schema;
    if (bodySchema) {
      const resolved = resolveSchema(bodySchema, this.doc);
      const required = new Set(resolved?.required ?? []);
      for (const [name, prop] of Object.entries(resolved?.properties ?? {})) {
        params.push(this.propertyToInfo(name, prop, required.has(name)));
      }
    }
    return params;
  }

  private parameterToInfo(p: OpenApiParameter): ParamInfo {
    const sch = p.schema ?? {};
    return {
      name: p.name,
      required: !!p.required,
      type: schemaTypeLabel(sch),
      description: p.description ?? sch.description,
      defaultValue: sch.default,
      enumValues: extractEnum(sch, this.doc),
    };
  }

  private propertyToInfo(name: string, sch: OpenApiSchema, required: boolean): ParamInfo {
    return {
      name,
      required,
      type: schemaTypeLabel(sch),
      description: sch.description,
      defaultValue: sch.default,
      enumValues: extractEnum(sch, this.doc),
    };
  }
}

function refName(sch?: OpenApiSchema): string | undefined {
  if (!sch) return undefined;
  if (sch.$ref) return sch.$ref.split("/").pop();
  if (sch.items?.$ref) return sch.items.$ref.split("/").pop();
  return undefined;
}

function resolveSchema(sch: OpenApiSchema, doc: OpenApiDoc): OpenApiSchema | undefined {
  if (sch.$ref) {
    const name = sch.$ref.split("/").pop();
    if (!name) return undefined;
    const target = doc.components?.schemas?.[name];
    return target ? resolveSchema(target, doc) : undefined;
  }
  if (sch.allOf?.length) {
    const merged: OpenApiSchema = { ...sch };
    for (const part of sch.allOf) {
      const r = resolveSchema(part, doc);
      if (r) Object.assign(merged, r);
    }
    return merged;
  }
  return sch;
}

function extractEnum(sch: OpenApiSchema, doc: OpenApiDoc): string[] | undefined {
  const r = resolveSchema(sch, doc);
  if (r?.enum && r.enum.every((v) => typeof v === "string")) {
    return r.enum as string[];
  }
  return undefined;
}

function schemaTypeLabel(sch: OpenApiSchema): string {
  if (sch.$ref) return sch.$ref.split("/").pop() ?? "unknown";
  if (sch.allOf?.[0]?.$ref) return sch.allOf[0].$ref.split("/").pop() ?? "unknown";
  const t = Array.isArray(sch.type)
    ? sch.type.filter((x) => x !== "null").join("|") || "unknown"
    : sch.type ?? "unknown";
  if (t === "array") {
    const item = sch.items ? schemaTypeLabel(sch.items) : "unknown";
    return `${item}[]`;
  }
  return t;
}
