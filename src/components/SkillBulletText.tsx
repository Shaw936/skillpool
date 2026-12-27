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
