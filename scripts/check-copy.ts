import assert from 'node:assert/strict';
import { splitBannerMessage } from '../src/i18n/bannerCallout';
import { getCharacterSelectCopy, TRANSLATIONS, type Locale } from '../src/i18n/translations';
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

check('every skill card has V4 metadata and a dedicated cooldown row, not cooldown mixed into bullets', () => {
  for (const locale of locales) {
    const select = TRANSLATIONS[locale].select;
    assert.ok(select.cooldownLabel.trim().length > 0, `${locale} missing cooldownLabel`);
    for (const id of characters) {
      const copy = select[id];
      assert.ok(copy.roleTag.trim().length > 0, `${locale}.${id} missing roleTag`);
      assert.ok(copy.skillName.trim().length > 0, `${locale}.${id} missing skillName`);
      assert.ok(copy.summary.trim().length > 0, `${locale}.${id} missing summary`);
      assert.ok(copy.cooldown.trim().length > 0, `${locale}.${id} missing cooldown`);
      assert.ok(!/斯诺克|snooker/i.test(copy.cooldown), `${locale}.${id} cooldown mentions the other mode inline`);
      assert.equal('shortTag' in copy, false, `${locale}.${id} should not carry a duplicate shortTag`);
      assert.ok(copy.bullets.length >= 3 && copy.bullets.length <= 4, `${locale}.${id} bullet count`);
      for (const line of copy.bullets) {
        assert.ok(line.trim().length > 0, `${locale}.${id} empty bullet`);
        assert.ok(!/冷却|cooldown/i.test(line), `${locale}.${id} cooldown text still in bullets: ${line}`);
      }
      const eightBallCopy = getCharacterSelectCopy(locale, id, 'eight_ball');
      assert.deepEqual(eightBallCopy.bullets, copy.bullets, `${locale}.${id} eight-ball bullets changed`);
      const snookerCopy = getCharacterSelectCopy(locale, id, 'snooker');
      if (copy.snookerNote) {
        assert.equal(
          snookerCopy.bullets.length,
          copy.bullets.length + 1,
          `${locale}.${id} snooker note was not appended`
        );
        assert.equal(snookerCopy.bullets.at(-1), copy.snookerNote, `${locale}.${id} snooker note mismatch`);
      } else {
        assert.deepEqual(snookerCopy.bullets, copy.bullets, `${locale}.${id} unexpected snooker bullets`);
      }
      assert.equal(
        snookerCopy.cooldown,
        copy.snookerCooldown ?? copy.cooldown,
        `${locale}.${id} snooker cooldown text changed`
      );
      if (copy.snookerCooldown) {
        assert.notEqual(copy.snookerCooldown, copy.cooldown, `${locale}.${id} snooker cooldown override is redundant`);
      }
    }
  }
});

function compactZh(text: string): string {
  return text
    .replace(/玩家\s*[12]/g, '')
    .replace(/[\s！!。，,·：:+\-—×()（）]/g, '');
}

function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function sampleBanners(locale: Locale): string[] {
  const b = TRANSLATIONS[locale].banners;
  const p1 = locale === 'zh' ? '玩家 1' : 'Player 1';
  const p2 = locale === 'zh' ? '玩家 2' : 'Player 2';
  const reasons =
    locale === 'zh'
      ? ['母球洗袋', '未撞到球', '首撞错球', '无进袋无碰库']
      : ['Scratch', 'No hit', 'Wrong first contact', 'No pot or rail'];
  const groups = locale === 'zh' ? ['全色球 (1–7)', '花色球 (9–15)'] : ['Solids (1–7)', 'Stripes (9–15)'];
  const nextLabels =
    locale === 'zh'
      ? ['红球', '任意彩球', '黄球', '绿球', '棕球', '蓝球', '粉球', '黑球']
      : ['Red', 'Any Color', 'Yellow', 'Green', 'Brown', 'Blue', 'Pink', 'Black'];

  return [
    b.initialBreak(p1),
    b.cueBallPlaced(p1),
    b.lawrenceFired(1550),
    b.lawrenceDominantStreak(p1, 2),
    b.lawrenceCooldownRefreshed,
    b.jebsonFired,
    b.yunFired,
    b.rudeusFired,
    b.rudeusCooldownRefreshed,
    b.rudeusCooldownReduced(1),
    b.rudeusCueSelected(p1),
    b.rudeusCueSelected(p1, true),
    b.esdeathFired,
    b.esdeathCooldownRefreshed,
    b.rezeFired,
    b.mikasaFired,
    b.mikasaAnchorPlanted(p1),
    b.mikasaGrappleDone(p1),
    b.mikasaCooldownRefreshed,
    b.celestePlaced(p1),
    b.celesteFired,
    b.celesteCancelled,
    b.rezeBurnNoStreak(p1, p2),
    ...nextLabels.map((label) => b.snookerRezeBurnNoStreak(p1, 4, p2, label)),
    b.breakEightRespot(p1),
    ...reasons.map((reason) => b.breakFoul(reason, p2)),
    b.breakPocketContinue(p1, 2),
    b.breakNoPocket(p2),
    b.earlyEightLoss(p1),
    b.eightFoulLoss(p1, reasons[0]),
    b.cleanEightWin(p1),
    b.surrenderWinReason(p1, p2),
    b.winnerBanner(p2, b.earlyEightLoss(p1)),
    b.congratsWinner(p2),
    ...reasons.map((reason) => b.foulBallInHand(p1, reason, p2)),
    ...groups.map((group) => b.openLockCleared(p1, group)),
    ...groups.map((group) => b.openLockContinue(p1, group)),
    b.openNoPocket(p2),
    ...groups.map((group) => b.assignedCleared(p1, group)),
    b.assignedStreak(p1, 2),
    b.switchTurnTargetEight(p2),
    ...groups.map((group) => b.switchTurnTargetGroup(p2, group)),
    b.snookerInitialBreak(p1),
    ...nextLabels.map((label) => b.snookerFoul(p1, reasons[0], p2, 4, false, label)),
    ...nextLabels.map((label) => b.snookerPotRed(p1, 1, 4, label)),
    ...nextLabels.map((label) => b.snookerPotColor(p1, label, 4, 4, false, label)),
    ...nextLabels.map((label) => b.snookerEndgamePot(p1, label, label, 4)),
    b.snookerRespottedBlack(0),
    b.snookerFrameWin(p1, 10, 5),
    ...nextLabels.map((label) => b.snookerSwitchTurn(p2, label)),
  ];
}

check('event banner is split into a short floating title and its detail', () => {
  assert.deepEqual(
    splitBannerMessage('玩家 1 开球！下一球：红球'),
    { title: '玩家 1 开球', detail: '下一球：红球' }
  );
  assert.deepEqual(
    splitBannerMessage('Foul! +4 pts · Next: Red'),
    { title: 'Foul', detail: '+4 pts · Next: Red' }
  );
  assert.deepEqual(splitBannerMessage('轮换至 玩家 2 出杆'), {
    title: '轮换至 玩家 2 出杆',
    detail: '',
  });
  assert.deepEqual(splitBannerMessage('Single line event'), {
    title: 'Single line event',
    detail: '',
  });
});

check('event callouts stay short and free of filler clichés', () => {
  const banned = ['震撼', '华丽', '极致', '精彩', '不容错过', '让我们', '值得注意', '综上', '赋能', '燃爆', '巅峰'];
  for (const locale of locales) {
    for (const banner of sampleBanners(locale)) {
      assert.ok(banner.length > 0 && banner.trim() === banner, `blank or padded banner: ${banner}`);
      const { title, detail } = splitBannerMessage(banner);
      assert.ok(title.length > 0, `missing title: ${banner}`);
      if (locale === 'zh') {
        assert.ok(compactZh(title).length <= 13, `zh title too long: ${title}`);
        assert.ok(compactZh(detail).length <= 13, `zh detail too long: ${detail}`);
      } else {
        assert.ok(wordCount(title) <= 10, `en title too long: ${title}`);
        assert.ok(wordCount(detail) <= 12, `en detail too long: ${detail}`);
      }
      for (const word of banned) {
        assert.ok(!banner.includes(word), `filler word "${word}" in banner: ${banner}`);
      }
    }
  }
});

check('snooker callouts always name the colour of the next ball', () => {
  for (const locale of locales) {
    const b = TRANSLATIONS[locale].banners;
    const p1 = locale === 'zh' ? '玩家 1' : 'Player 1';
    const p2 = locale === 'zh' ? '玩家 2' : 'Player 2';
    const marker = locale === 'zh' ? '下一球：' : 'Next: ';
    const labels =
      locale === 'zh'
        ? ['红球', '任意彩球', '黄球', '绿球', '棕球', '蓝球', '粉球', '黑球']
        : ['Red', 'Any Color', 'Yellow', 'Green', 'Brown', 'Blue', 'Pink', 'Black'];
    const texts = [
      b.snookerInitialBreak(p1),
      b.snookerRespottedBlack(0),
      ...labels.flatMap((label) => [
        b.snookerFoul(p1, 'Reason', p2, 4, false, label),
        b.snookerPotRed(p1, 1, 4, label),
        b.snookerPotColor(p1, label, 4, 4, false, label),
        b.snookerEndgamePot(p1, label, label, 4),
        b.snookerRezeBurnNoStreak(p1, 4, p2, label),
        b.snookerSwitchTurn(p2, label),
      ]),
    ];
    for (const text of texts) {
      assert.ok(text.includes(marker), `snooker callout must state the next ball: ${text}`);
    }
    for (const label of labels) {
      for (const text of [
        b.snookerFoul(p1, 'Reason', p2, 4, false, label),
        b.snookerPotRed(p1, 1, 4, label),
        b.snookerPotColor(p1, label, 4, 4, false, label),
        b.snookerEndgamePot(p1, label, label, 4),
        b.snookerRezeBurnNoStreak(p1, 4, p2, label),
        b.snookerSwitchTurn(p2, label),
      ]) {
        assert.ok(text.includes(label), `next-ball colour "${label}" missing from: ${text}`);
      }
    }
  }
});

console.log(`Copy checks passed: ${passed}`);
