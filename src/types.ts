export type Language = "python" | "typescript" | "rust";

export interface ParamInfo {
  name: string;
  required: boolean;
  type: string;
  description?: string;
  defaultValue?: unknown;
  enumValues?: string[];
}

export interface MethodInfo {
  operationId: string;
  tag: string;
  summary: string;
  description: string;
  params: ParamInfo[];
  responseTypeRef?: string;
  requestBodyTypeRef?: string;
  httpMethod: string;
  httpPath: string;
}

export interface ChannelInfo {
  name: string;
  address: string;
  title: string;
  description: string;
  messages: { name: string; ref?: string; summary?: string }[];
}

export interface TypeInfo {
  name: string;
  schema: unknown;
  refs: string[];
}
