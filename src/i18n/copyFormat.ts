/** A bullet starting with this prefix renders as a subheading instead of a list item. */
export const SKILL_SUBHEADING_PREFIX = '## ';

export function isSkillSubheading(line: string): boolean {
  return line.startsWith(SKILL_SUBHEADING_PREFIX);
}
