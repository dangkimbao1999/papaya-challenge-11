import type { TraceEntry } from "@/lib/domain/types";

function summarize(value: unknown) {
  const text = JSON.stringify(value);
  if (!text) {
    return "";
  }
  return text.length > 600 ? `${text.slice(0, 597)}...` : text;
}

export class TraceCollector {
  private entries: TraceEntry[] = [];

  add(step: string, kind: TraceEntry["kind"], input: unknown, output: unknown) {
    this.entries.push({
      id: `trace-${this.entries.length + 1}`,
      at: new Date().toISOString(),
      step,
      kind,
      input: summarize(input),
      output: summarize(output),
    });
  }

  list() {
    return this.entries;
  }
}

