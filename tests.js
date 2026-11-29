/* تست منطق امتیاز شلم‌نویس — اجرا: node tests.js */
'use strict';
const assert = require('assert');
const { computeHandResult, computeTotals, nextDealer, parseNum, fa } = require('./app.js');

// حسین (bottom) و معین (top) = تیم ۱ (index 0) ؛ امیر (right) و پارسا (left) = تیم ۲ (index 1)
const seats = { bottom: 'حسین', top: 'معین', right: 'امیر', left: 'پارسا' };

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed++;
    console.log('  ✗ ' + name + '\n    ' + e.message);
  }
}

const H = (bidder, bid, x) => ({
  dealer: 'bottom',
  bidder,
  bidType: bid === 'kaf' ? 'kafShelem' : 'normal',
  bid: bid === 'kaf' ? null : bid,
  bidderTeamPoints: x,
});

console.log('جدول مثال‌های سند:');
const cases = [
  // [#, hand, scoringTeam, points, outcome, endsGame, gameWinner]
  [1, H('left', 150, 160), 1, 160, 'made', false, null],
  [2, H('left', 150, 150), 1, 150, 'made', false, null],
  // توجه: جدول سند برای مثال ۳ نوشته «+۲۰۰ (۶۰+۱۴۰)»، اما طبق الگوریتم سند (y + B) و هم‌خوان با مثال‌های ۵ و ۸،
  // نتیجه ۶۰ + ۱۵۰ = ۲۱۰ است. اینجا از الگوریتم پیروی شده است.
  [3, H('left', 150, 140), 0, 210, 'set', false, null],
  [4, H('bottom', 120, 95), 1, 400, 'set400', false, null],
  [5, H('bottom', 120, 100), 1, 220, 'set', false, null],
  [6, H('right', 140, 200), 1, 800, 'shelem', false, null],
  [7, H('right', 200, 200), 1, 800, 'shelem', false, null],
  [8, H('right', 200, 195), 0, 205, 'set', false, null],
  [9, H('top', 'kaf', 200), 0, 1600, 'kafShelemWin', true, 0],
  [10, H('top', 'kaf', 195), null, 0, 'kafShelemLose', true, 1],
];
for (const [n, hand, team, pts, outcome, ends, winner] of cases) {
  test(`مثال ${n}`, () => {
    const r = computeHandResult(hand, seats);
    assert.deepStrictEqual(r, { scoringTeam: team, points: pts, outcome, endsGame: ends, gameWinner: winner });
  });
}

console.log('چرخش پخش‌کننده:');
test('bottom → right → top → left → bottom', () => {
  const seq = ['bottom'];
  for (let i = 0; i < 4; i++) seq.push(nextDealer(seq[seq.length - 1]));
  assert.deepStrictEqual(seq, ['bottom', 'right', 'top', 'left', 'bottom']);
});

console.log('پایان بازی:');
const game = (hands) => ({ seats, hands });
test('۱۵۰۰ + ۱۶۰ = ۱۶۶۰ ← تیم ۱ برنده', () => {
  const hands = [
    H('bottom', 140, 200), // شلم: تیم ۱ +۸۰۰ → ۸۰۰
    H('right', 120, 95), // تیم ۲ بیش از ۱۰۰ باخت: تیم ۱ +۴۰۰ → ۱۲۰۰
    H('top', 150, 160), // تیم ۱ گرفت: +۱۶۰ → ۱۳۶۰
    H('bottom', 140, 140), // تیم ۱ گرفت: +۱۴۰ → ۱۵۰۰
  ];
  let t = computeTotals(game(hands));
  assert.deepStrictEqual(t.totals, [1500, 0]);
  assert.strictEqual(t.winner, null);
  hands.push(H('top', 150, 160)); // +۱۶۰ → ۱۶۶۰
  t = computeTotals(game(hands));
  assert.strictEqual(t.totals[0], 1660);
  assert.strictEqual(t.winner, 0);
  assert.strictEqual(t.endIndex, 4);
});

test('کف و شلم ناموفق بازی را تمام می‌کند و امتیاز نمی‌دهد', () => {
  const t = computeTotals(game([H('left', 150, 160), H('top', 'kaf', 195)]));
  assert.deepStrictEqual(t.totals, [0, 160]);
  assert.strictEqual(t.winner, 1);
  assert.strictEqual(t.endIndex, 1);
});

test('دست‌های بعد از پایان بازی در جمع حساب نمی‌شوند', () => {
  const t = computeTotals(game([H('top', 'kaf', 200), H('left', 150, 160)]));
  assert.deepStrictEqual(t.totals, [1600, 0]);
  assert.strictEqual(t.winner, 0);
  assert.strictEqual(t.ignoredHands, 1);
});

test('بدون دست: جمع صفر و بدون برنده', () => {
  const t = computeTotals(game([]));
  assert.deepStrictEqual(t.totals, [0, 0]);
  assert.strictEqual(t.winner, null);
});

console.log('ارقام:');
test('parseNum ارقام فارسی و انگلیسی', () => {
  assert.strictEqual(parseNum('۱۵۰'), 150);
  assert.strictEqual(parseNum('150'), 150);
  assert.strictEqual(parseNum('١٥٠'), 150);
  assert.strictEqual(parseNum('۱5۰'), 150);
  assert.strictEqual(parseNum('abc'), null);
  assert.strictEqual(parseNum(''), null);
});
test('fa', () => assert.strictEqual(fa(1660), '۱۶۶۰'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
