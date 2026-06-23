// calc.js — 纯计算函数。UMD：前端挂全局 Calc，Node 可 require。无 DOM 依赖。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Calc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function num(x) {
    const n = Number(x);
    return isFinite(n) ? n : 0;
  }

  function housingCost(c) {
    return num(c.rent) + num(c.utilities) + num(c.internet) + num(c.property);
  }
  function transitCost(c) {
    return num(c.gas) + num(c.electric) + num(c.parking) + num(c.toll) + num(c.transit);
  }
  function oneTimeMonthly(c, settings) {
    const months = Math.max(1, num(settings.leaseMonths));
    return num(c.agencyFee) / months + num(c.moving);
  }
  function commuteHours(c, settings) {
    const perDay = (num(c.commuteAM) + num(c.commutePM)) / 60;
    return perDay * num(settings.workDays);
  }
  function timeCost(c, settings) {
    return commuteHours(c, settings) * num(settings.hourlyCost);
  }
  function realCost(c, settings) {
    return housingCost(c) + transitCost(c) + oneTimeMonthly(c, settings) + timeCost(c, settings);
  }
  function costBreakdown(c, settings) {
    return {
      housing: housingCost(c) + oneTimeMonthly(c, settings),
      transit: transitCost(c),
      time: timeCost(c, settings),
    };
  }

  function qualityScore(scores, weights) {
    let wsum = 0, acc = 0;
    for (const k of Object.keys(weights || {})) {
      acc += num(scores[k]) * num(weights[k]);
      wsum += num(weights[k]);
    }
    if (wsum === 0) return 0;
    return acc / wsum;
  }

  function round1(x) { return Math.round(x * 10) / 10; }

  function buildReason(best, sorted, settings) {
    const base = sorted[0];
    const bname = best.candidate.name || '该方案';
    if (best === base) {
      if (sorted.length < 2) return '';
      const second = sorted[1];
      const diffCost = Math.round(second.cost - base.cost);
      const diffHours = round1(second.hours - base.hours);
      const sname = second.candidate.name || '次低方案';
      return `选【${bname}】，真实月成本 ¥${Math.round(base.cost)} 为最低，比次低【${sname}】省 ¥${diffCost}/月（通勤少 ${diffHours} 小时）`;
    }
    const diffCost = Math.round(best.cost - base.cost);
    const pct = base.cost > 0 ? ((diffCost / base.cost) * 100).toFixed(1) : '0';
    const diffQ = round1(best.quality - base.quality);
    const basename = base.candidate.name || '最低成本方案';
    return `选【${bname}】，与最低成本【${basename}】仅差 ¥${diffCost}/月（差 ${pct}%），但质量分高出 ${diffQ}，性价比更优`;
  }

  function recommend(candidates, weights, settings) {
    if (!candidates || candidates.length === 0) {
      return { recommended: null, reason: '', sorted: [] };
    }
    const enriched = candidates.map((c) => ({
      candidate: c,
      cost: realCost(c, settings),
      quality: qualityScore(c.scores || {}, weights || {}),
      hours: commuteHours(c, settings),
      breakdown: costBreakdown(c, settings),
    }));
    const sorted = enriched.slice().sort((a, b) => a.cost - b.cost);
    if (sorted.length === 1) {
      return { recommended: sorted[0], reason: '', sorted };
    }
    const minCost = sorted[0].cost;
    const threshold = minCost * num(settings.recommendThreshold || 0.08);
    const close = sorted.filter((x) => x.cost - minCost <= threshold);
    let best = close[0];
    for (const x of close) if (x.quality > best.quality) best = x;
    return { recommended: best, reason: buildReason(best, sorted, settings), sorted };
  }

  const Calc = {
    version: '0.4.0',
    num, housingCost, transitCost, oneTimeMonthly, commuteHours, timeCost, realCost, costBreakdown, qualityScore, buildReason, recommend,
  };
  return Calc;
});
