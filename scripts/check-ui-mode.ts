import assert from 'node:assert/strict';
import {
  detectUiMode,
  parseUiModePreference,
  type UiModeSignals,
} from '../src/config/uiMode';

const desktop = (overrides: Partial<UiModeSignals> = {}): UiModeSignals => ({
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/161.0.0.0 Safari/537.36',
  coarsePointer: false,
  fineHoverPointer: true,
  maxTouchPoints: 0,
  ...overrides,
});

assert.equal(detectUiMode(desktop()), 'desktop');
assert.equal(
  detectUiMode(
    desktop({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/81.0.4044.138 Safari/537.36 NetType/WIFI MicroMessenger/7.0.20.1781(0x6700143B) WindowsWechat(0x63090a13) UnifiedPCWindowsWechat(0xf2540713) XWEB/11275 Flue',
    })
  ),
  'desktop',
  'desktop WeChat must not be treated as a phone'
);
assert.equal(
  detectUiMode(
    desktop({
      coarsePointer: true,
      fineHoverPointer: false,
      maxTouchPoints: 10,
    })
  ),
  'desktop',
  'a touchscreen Windows laptop keeps the desktop layout'
);
assert.equal(
  detectUiMode(
    desktop({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    })
  ),
  'desktop',
  'a Mac stays on the desktop layout'
);
assert.equal(
  detectUiMode(
    desktop({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      coarsePointer: true,
      fineHoverPointer: false,
      maxTouchPoints: 5,
    })
  ),
  'mobile',
  'iPad desktop-mode UA is detected by its touch pointer'
);
assert.equal(
  detectUiMode(
    desktop({
      userAgent:
        'Mozilla/5.0 (Linux; Android 10; NOH-AN00) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.50',
      coarsePointer: true,
      fineHoverPointer: false,
      maxTouchPoints: 5,
    })
  ),
  'mobile',
  'Android WeChat remains mobile'
);
assert.equal(
  detectUiMode(
    desktop({
      userAgent:
        'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      coarsePointer: true,
      fineHoverPointer: true,
      maxTouchPoints: 5,
    })
  ),
  'mobile',
  'an Android tablet with a trackpad still uses its phone UA signal'
);
assert.equal(parseUiModePreference('desktop'), 'desktop');
assert.equal(parseUiModePreference('MOBILE'), 'mobile');
assert.equal(parseUiModePreference(' auto '), 'auto');
assert.equal(parseUiModePreference('tablet'), null);
assert.equal(parseUiModePreference(null), null);

console.log('check-ui-mode: 12 assertions passed');
