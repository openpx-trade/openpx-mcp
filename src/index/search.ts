import MiniSearch from "minisearch";
import type { MethodInfo } from "../types.js";

export class MethodSearch {
  private readonly mini: MiniSearch<MethodInfo & { id: string }>;
  private readonly methods: MethodInfo[];

  constructor(methods: MethodInfo[]) {
    this.methods = methods;
    this.mini = new MiniSearch({
      fields: ["operationId", "summary", "description", "tag"],
      storeFields: ["operationId", "tag", "summary"],
      idField: "id",
      searchOptions: {
        boost: { operationId: 4, summary: 2, tag: 1.5 },
        prefix: true,
        fuzzy: 0.2,
      },
    });
    this.mini.addAll(methods.map((m) => ({ ...m, id: m.operationId })));
  }

  search(query: string, tag?: string): MethodInfo[] {
    if (!query.trim()) {
      return tag
        ? this.methods.filter((m) => m.tag.toLowerCase() === tag.toLowerCase())
        : this.methods;
    }
    const hits = this.mini.search(query);
    let results = hits
      .map((h) => this.methods.find((m) => m.operationId === h.id))
      .filter((m): m is MethodInfo => !!m);
    if (tag) {
      results = results.filter((m) => m.tag.toLowerCase() === tag.toLowerCase());
    }
    return results;
  }
}
