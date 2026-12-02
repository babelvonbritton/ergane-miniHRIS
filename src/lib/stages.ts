// The message key for a hiring-pipeline stage's label. The
// four built-in stages are seed data ("Applied", "Screening",
// "Interview", plus "Hired" created on demand by the hire
// flow), so their display names live in the messages, not in
// the database. A custom stage name has no key: the caller
// renders the raw name instead, because passing an unknown
// name to the translator would render as "stages.<name>".
const STAGE_LABEL_KEYS: Record<string, string> = {
  Applied: "applied",
  Screening: "screening",
  Interview: "interview",
  Hired: "hired",
};

export function stageLabelKey(name: string): string | null {
  return STAGE_LABEL_KEYS[name] ?? null;
}
