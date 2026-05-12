import { readFileSync } from "node:fs";
import yaml from "js-yaml";
import type { ChannelInfo } from "../types.js";

interface AsyncApiDoc {
  info: { version: string; title: string; description?: string };
  channels: Record<string, AsyncApiChannel>;
  components?: { messages?: Record<string, AsyncApiMessage> };
}

interface AsyncApiChannel {
  address?: string;
  title?: string;
  description?: string;
  messages?: Record<string, { $ref?: string }>;
}

interface AsyncApiMessage {
  summary?: string;
  description?: string;
  payload?: unknown;
}

export class AsyncApiIndex {
  readonly version: string;
  readonly title: string;
  readonly description: string;
  readonly raw: string;
  private readonly doc: AsyncApiDoc;
  private readonly byName = new Map<string, ChannelInfo>();

  constructor(rawYaml: string) {
    this.raw = rawYaml;
    const parsed = yaml.load(rawYaml) as AsyncApiDoc;
    this.doc = parsed;
    this.version = parsed.info?.version ?? "unknown";
    this.title = parsed.info?.title ?? "OpenPX WebSocket";
    this.description = parsed.info?.description ?? "";

    for (const [name, ch] of Object.entries(parsed.channels ?? {})) {
      const messages: ChannelInfo["messages"] = [];
      for (const [msgName, msgRef] of Object.entries(ch.messages ?? {})) {
        const ref = msgRef.$ref;
        const refName = ref?.split("/").pop();
        const target = refName ? parsed.components?.messages?.[refName] : undefined;
        messages.push({
          name: msgName,
          ref: refName,
          summary: target?.summary ?? target?.description?.split("\n")[0],
        });
      }
      this.byName.set(name, {
        name,
        address: ch.address ?? `/${name}`,
        title: ch.title ?? name,
        description: ch.description ?? "",
        messages,
      });
    }
  }

  static fromFile(path: string): AsyncApiIndex {
    return new AsyncApiIndex(readFileSync(path, "utf8"));
  }

  list(): ChannelInfo[] {
    return Array.from(this.byName.values());
  }

  get(name: string): ChannelInfo | undefined {
    return this.byName.get(name);
  }

  message(name: string): AsyncApiMessage | undefined {
    return this.doc.components?.messages?.[name];
  }
}
