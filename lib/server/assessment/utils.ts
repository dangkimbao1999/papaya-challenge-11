export function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function isDateWithinRange(target: string, start: string, end: string) {
  return target >= start && target <= end;
}

export function toLowerTokens(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function dedupeCitations<T extends { clauseId: string }>(citations: T[]) {
  const seen = new Set<string>();
  return citations.filter((citation) => {
    if (seen.has(citation.clauseId)) {
      return false;
    }
    seen.add(citation.clauseId);
    return true;
  });
}

