export interface ProfileGateInput {
  personalDescription: string;
  skills: string;
  rankingPrompt: string;
}

const REQUIRED: Array<{ key: keyof ProfileGateInput; label: string }> = [
  { key: "personalDescription", label: "personal experience" },
  { key: "skills", label: "skills" },
  { key: "rankingPrompt", label: "ranking prompt" },
];

/** Labels of Settings fields that must be non-empty before a pipeline run. */
export function missingProfileFields(settings: ProfileGateInput): string[] {
  return REQUIRED.filter(({ key }) => settings[key].trim().length === 0).map(
    ({ label }) => label,
  );
}

export function profileGateMessage(missing: string[]): string {
  return `Fill Settings before running the pipeline. Missing: ${missing.join(", ")}.`;
}
