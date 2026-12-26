export type UiMode = 'desktop' | 'mobile';
export type UiModePreference = 'auto' | UiMode;

export const UI_MODE_STORAGE_KEY = 'skill-billiards-ui-mode';

export interface UiModeSignals {
  userAgent: string;
  coarsePointer: boolean;
  fineHoverPointer: boolean;
  maxTouchPoints: number;
}

export function parseUiModePreference(
  raw: string | null | undefined
): UiModePreference | null {
  const value = (raw ?? '').trim().toLowerCase();
  return value === 'auto' || value === 'desktop' || value === 'mobile'
    ? value
    : null;
}

/**
 * Pick the default layout for this browser. Desktop WeChat also includes
 * "MicroMessenger" in its UA, so phone brands and desktop OSes must stay
 * separate instead of treating every WeChat browser as mobile.
 */
export function detectUiMode({
  userAgent,
  coarsePointer,
  fineHoverPointer,
  maxTouchPoints,
}: UiModeSignals): UiMode {
  if (/Android|iPhone|iPad|iPod|HarmonyOS/i.test(userAgent)) return 'mobile';

  const desktopUa = /Windows NT|WindowsWechat|X11|Linux x86_64|CrOS/i.test(
    userAgent
  );
  const coarseOnlyTouch =
    maxTouchPoints > 0 && coarsePointer && !fineHoverPointer;
  // iPadOS may request desktop sites ("Macintosh") while still reporting a touch pointer.
  return coarseOnlyTouch && !desktopUa ? 'mobile' : 'desktop';
}
