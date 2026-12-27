/** Splits a full event sentence into a bold headline and a smaller detail line. */
export function splitBannerMessage(text: string): { title: string; detail: string } {
  const separated =
    text.match(/^([^！!。]+)[！!。]\s*([\s\S]*)$/) ??
    text.match(/^([^.]+)\.\s+([\s\S]*)$/);
  if (!separated) {
    return { title: text.replace(/[！!。.\s]+$/, ''), detail: '' };
  }
  return { title: separated[1].trim(), detail: separated[2].trim() };
}
