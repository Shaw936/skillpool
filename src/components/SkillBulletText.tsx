import { isSkillSubheading, SKILL_SUBHEADING_PREFIX } from '../i18n/copyFormat';

/** Renders "Label: text" skill bullets with a bold label, independent of locale. */
export function SkillBulletText({ line }: { line: string }) {
  const match = line.match(/^([^：:]{1,24}[：:])\s*([\s\S]*)$/);
  if (!match) return <>{line}</>;
  return (
    <>
      <strong className="font-semibold text-slate-100">{match[1]}</strong>{' '}
      {match[2]}
    </>
  );
}

/** Shared bullet list renderer for the local and online character cards. */
export function SkillBulletList({
  lines,
  dotClass,
  className,
}: {
  lines: string[];
  dotClass: string;
  className: string;
}) {
  return (
    <ul className={className}>
      {lines.map((line, i) =>
        isSkillSubheading(line) ? (
          <li
            key={i}
            className="pt-1.5 first:pt-0 text-[11px] font-bold tracking-wide text-slate-100"
          >
            {line.slice(SKILL_SUBHEADING_PREFIX.length)}
          </li>
        ) : (
          <li key={i} className="flex items-start gap-1.5">
            <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
            <span>
              <SkillBulletText line={line} />
            </span>
          </li>
        )
      )}
    </ul>
  );
}
