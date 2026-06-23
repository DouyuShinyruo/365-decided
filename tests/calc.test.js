// tests/calc.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const Calc = require('../calc.js');

test('calc 模块可加载且有版本号', () => {
  assert.ok(Calc);
  assert.ok(typeof Calc.version === 'string');
});

const num = (x) => (isFinite(Number(x)) ? Number(x) : 0);

test('num 把空/字符串安全转 0', () => {
  assert.strictEqual(Calc.num(''), 0);
  assert.strictEqual(Calc.num(null), 0);
  assert.strictEqual(Calc.num('3600'), 3600);
});

test('housingCost 住房月成本', () => {
  const c = { rent: 3600, utilities: 300, internet: 100, property: 200 };
  assert.strictEqual(Calc.housingCost(c), 4200);
  assert.strictEqual(Calc.housingCost({ rent: 3600 }), 3600); // 缺字段=0
});

test('transitCost 通勤现金（全字段相加，未填=0）', () => {
  const c = { gas: 800, electric: 0, parking: 600, toll: 100, transit: 0 };
  assert.strictEqual(Calc.transitCost(c), 1500);
});

test('oneTimeMonthly 中介费摊销到租期', () => {
  const c = { agencyFee: 3600, moving: 600 };
  assert.strictEqual(Calc.oneTimeMonthly(c, { leaseMonths: 12 }), 3600 / 12 + 600);
  assert.strictEqual(Calc.oneTimeMonthly(c, { leaseMonths: 0 }), 3600 + 600); // 0 当 1 防 除零
});

test('commuteHours 月通勤小时', () => {
  const c = { commuteAM: 52, commutePM: 80 };
  assert.strictEqual(Calc.commuteHours(c, { workDays: 22 }), (52 + 80) / 60 * 22);
});

test('timeCost = 通勤小时 × 每小时成本', () => {
  const c = { commuteAM: 60, commutePM: 60 };
  const h = Calc.commuteHours(c, { workDays: 22 });
  assert.strictEqual(Calc.timeCost(c, { workDays: 22, hourlyCost: 50 }), h * 50);
  assert.strictEqual(Calc.timeCost(c, { workDays: 22, hourlyCost: 0 }), 0); // 未设=0
});

test('realCost = 住房 + 通勤 + 一次性 + 时间', () => {
  const c = { rent: 3600, utilities: 300, internet: 100, property: 0,
              gas: 800, parking: 600, commuteAM: 52, commutePM: 80, agencyFee: 0 };
  const s = { workDays: 22, hourlyCost: 50, leaseMonths: 12 };
  const expected = Calc.housingCost(c) + Calc.transitCost(c) + Calc.oneTimeMonthly(c, s) + Calc.timeCost(c, s);
  assert.strictEqual(Calc.realCost(c, s), expected);
});

test('costBreakdown 三段：住房(含一次性)/交通/时间', () => {
  const c = { rent: 3600, utilities: 300, internet: 100, gas: 800, parking: 600,
              commuteAM: 60, commutePM: 60, agencyFee: 1200 };
  const s = { workDays: 22, hourlyCost: 50, leaseMonths: 12 };
  const bd = Calc.costBreakdown(c, s);
  assert.strictEqual(bd.housing, 3600 + 300 + 100 + 1200 / 12); // 房租+水电+网+中介摊销
  assert.strictEqual(bd.transit, 800 + 600);
  assert.strictEqual(bd.time, Calc.timeCost(c, s));
  assert.strictEqual(bd.housing + bd.transit + bd.time, Calc.realCost(c, s));
});

test('qualityScore 占比加权', () => {
  const scores = { space: 8, light: 4 };
  const weights = { space: 30, light: 10 };
  // (8*30 + 4*10)/(30+10) = 280/40 = 7
  assert.strictEqual(Calc.qualityScore(scores, weights), 7);
});

test('qualityScore 支持任意维度 key（增删维度）', () => {
  const scores = { a: 6, b: 6, c: 6 };
  const weights = { a: 1, b: 1, c: 1 };
  assert.strictEqual(Calc.qualityScore(scores, weights), 6);
});

test('qualityScore 全 0 权重返回 0', () => {
  assert.strictEqual(Calc.qualityScore({ space: 8 }, { space: 0 }), 0);
  assert.strictEqual(Calc.qualityScore({}, {}), 0);
});

test('qualityScore 缺 scores 的维度按 0 算', () => {
  const weights = { space: 10, light: 10 };
  assert.strictEqual(Calc.qualityScore({ space: 8 }, weights), (8 * 10) / 20);
});

test('recommend 空候选返回空', () => {
  const r = Calc.recommend([], {}, {});
  assert.strictEqual(r.recommended, null);
  assert.deepStrictEqual(r.sorted, []);
});

test('recommend 单候选无对比理由', () => {
  const cs = [{ id: 'a', name: 'A', rent: 3000, scores: { s: 5 } }];
  const r = Calc.recommend(cs, { s: 10 }, { workDays: 22, hourlyCost: 50, leaseMonths: 12, recommendThreshold: 0.08 });
  assert.strictEqual(r.recommended.candidate.id, 'a');
  assert.strictEqual(r.reason, '');
});

test('recommend 成本差距大 → 推成本最低', () => {
  const cs = [
    { id: 'near', name: '近', rent: 6000, scores: { s: 7 } },
    { id: 'far',  name: '远', rent: 2800, scores: { s: 8 }, gas: 2000 }, // 远地交通贵很多，但总成本仍更低
  ];
  const r = Calc.recommend(cs, { s: 10 }, { workDays: 22, hourlyCost: 50, leaseMonths: 12, recommendThreshold: 0.08 });
  assert.strictEqual(r.recommended.candidate.id, 'far'); // 远地总成本更低
  assert.ok(r.reason.includes('最低'));
});

test('recommend 成本接近 → 推质量高的', () => {
  // 两候选总成本几乎相同，但 B 质量高
  const cs = [
    { id: 'a', name: 'A', rent: 3000, scores: { s: 5 } },
    { id: 'b', name: 'B', rent: 3060, scores: { s: 9 } }, // 贵 60(2%)，质量高
  ];
  const r = Calc.recommend(cs, { s: 10 }, { workDays: 22, hourlyCost: 50, leaseMonths: 12, recommendThreshold: 0.08 });
  assert.strictEqual(r.recommended.candidate.id, 'b');
  assert.ok(r.reason.includes('仅差'));
  assert.ok(r.reason.includes('质量分高出'));
});

test('recommend sorted 按成本升序', () => {
  const cs = [
    { id: 'a', name: 'A', rent: 5000 },
    { id: 'b', name: 'B', rent: 2000 },
    { id: 'c', name: 'C', rent: 3000 },
  ];
  const r = Calc.recommend(cs, {}, { workDays: 22, hourlyCost: 0, leaseMonths: 12, recommendThreshold: 0.08 });
  assert.deepStrictEqual(r.sorted.map(x => x.candidate.id), ['b', 'c', 'a']);
});

test('recommend enriched 含 cost/quality/hours/breakdown', () => {
  const cs = [{ id: 'a', name: 'A', rent: 3000, commuteAM: 30, commutePM: 30, scores: { s: 5 } }];
  const r = Calc.recommend(cs, { s: 10 }, { workDays: 22, hourlyCost: 40, leaseMonths: 12, recommendThreshold: 0.08 });
  const x = r.sorted[0];
  assert.ok(typeof x.cost === 'number');
  assert.ok(typeof x.quality === 'number');
  assert.ok(typeof x.hours === 'number');
  assert.ok(x.breakdown && typeof x.breakdown.housing === 'number');
});
