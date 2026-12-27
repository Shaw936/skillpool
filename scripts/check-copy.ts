import assert from 'node:assert/strict';
import { splitBannerMessage } from '../src/i18n/bannerCallout';
import { TRANSLATIONS, type Locale } from '../src/i18n/translations';
import type { CharacterId } from '../src/types/game';

const characters: CharacterId[] = [
  'lawrence',
  'jebson',
  'yun',
  'rudeus',
  'esdeath',
  'reze',
  'mikasa',
  'celeste',
];
const locales: Locale[] = ['zh', 'en'];

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[ok] ${name}`);
}

check('every skill card is label-driven, short, and free of numeric tuning values', () => {
  for (const locale of locales) {
    for (const id of characters) {
      const copy = TRANSLATIONS[locale].select[id];
      const allText = [copy.roleTag, copy.shortTag, copy.skillName, copy.summary, ...copy.bullets].join(' ');
      assert.ok(!/[0-9０-９]/.test(allText), `${locale}.${id} still contains a digit: ${allText}`);
      assert.ok(copy.bullets.length >= 3 && copy.bullets.length <= 4, `${locale}.${id} bullet count`);
      assert.ok(
        copy.summary.length <= (locale === 'zh' ? 52 : 140),
        `${locale}.${id} summary too long: ${copy.summary.length}`
      );
      for (const line of copy.bullets) {
        assert.match(line, /^[^：:]{1,12}[：:]/, `${locale}.${id} missing bullet label: ${line}`);
        assert.ok(
          line.length <= (locale === 'zh' ? 60 : 155),
          `${locale}.${id} bullet too long: ${line.length}`
        );
      }
      assert.equal('stats' in copy, false, `${locale}.${id} should not show stat scores`);
    }
  }
});

check('event banner is split into a short floating title and its detail', () => {
  assert.deepEqual(
    splitBannerMessage('玩家 1 开球！按住左键向后拖拽或按住 Space 蓄力击球。'),
    { title: '玩家 1 开球', detail: '按住左键向后拖拽或按住 Space 蓄力击球。' }
  );
  assert.deepEqual(
    splitBannerMessage('Lawrence unleashed [Power Smash]! 200% speed — First-Contact Shockwave armed!'),
    { title: 'Lawrence unleashed [Power Smash]', detail: '200% speed — First-Contact Shockwave armed!' }
  );
  assert.deepEqual(
    splitBannerMessage('No balls pocketed on the break. Open table — turn passes to Player 2.'),
    { title: 'No balls pocketed on the break', detail: 'Open table — turn passes to Player 2.' }
  );
  assert.deepEqual(splitBannerMessage('Single line event'), {
    title: 'Single line event',
    detail: '',
  });
});

console.log(`Copy checks passed: ${passed}`);
