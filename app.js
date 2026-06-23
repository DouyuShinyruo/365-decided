// app.js — DOM 交互 + localStorage + 渲染。依赖全局 Calc（calc.js）。
'use strict';

const STORAGE_KEY = 'rent-decision-v1';

const DEFAULT_DIMS = [
  { key: 'space', name: '空间' },
  { key: 'light', name: '采光' },
  { key: 'quiet', name: '安静' },
  { key: 'decor', name: '装修' },
  { key: 'community', name: '小区环境' },
];
const DEFAULT_WEIGHTS = { space: 20, light: 20, quiet: 20, decor: 20, community: 20 };
const DEFAULT_SETTINGS = {
  hourlyCost: 50, monthlySalary: 0, workHours: 174, workDays: 22, leaseMonths: 12, recommendThreshold: 0.08,
};

function uid() { return 'c' + Math.random().toString(36).slice(2, 8); }

function defaultState() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    weights: { ...DEFAULT_WEIGHTS },
    dims: DEFAULT_DIMS.map((d) => ({ ...d })),
    candidates: [],
  };
}

function exampleCandidate(name, overrides) {
  return {
    id: uid(), name, transport: 'drive-gas',
    rent: 3600, utilities: 300, internet: 100, property: 0,
    gas: 800, electric: 0, parking: 600, toll: 0, transit: 0,
    commuteAM: 52, commutePM: 80, agencyFee: 0, moving: 0,
    scores: { space: 6, light: 5, quiet: 7, decor: 6, community: 6 },
    ...overrides,
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    return {
      settings: { ...DEFAULT_SETTINGS, ...(s.settings || {}) },
      weights: { ...DEFAULT_WEIGHTS, ...(s.weights || {}) },
      dims: (s.dims && s.dims.length ? s.dims : DEFAULT_DIMS).map((d) => ({ ...d })),
      candidates: Array.isArray(s.candidates) ? s.candidates : [],
    };
  } catch (e) {
    return defaultState();
  }
}

let saveTimer = null;
function saveState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 配额/禁用：静默降级 */ }
  }, 300);
}

let state = loadState();

// ---- render 主循环 ----
function render() {
  renderSettings();
  renderWeights();
  renderCandidates();
  renderResults();
}

// 占位，后续任务实现
function renderSettings() {
  const s = state.settings;
  const fields = ['hourlyCost', 'monthlySalary', 'workHours', 'workDays', 'leaseMonths', 'recommendThreshold'];
  fields.forEach((f) => {
    const el = document.getElementById(f);
    if (el) el.value = s[f];
  });
  document.getElementById('hourlyCost').oninput = (e) => { s.hourlyCost = Calc.num(e.target.value); saveState(); renderResults(); };
  document.getElementById('monthlySalary').oninput = (e) => { s.monthlySalary = Calc.num(e.target.value); saveState(); };
  document.getElementById('workHours').oninput = (e) => { s.workHours = Calc.num(e.target.value); saveState(); };
  document.getElementById('workDays').oninput = (e) => { s.workDays = Calc.num(e.target.value); saveState(); renderResults(); };
  document.getElementById('leaseMonths').oninput = (e) => { s.leaseMonths = Calc.num(e.target.value); saveState(); renderResults(); };
  document.getElementById('recommendThreshold').oninput = (e) => { s.recommendThreshold = Calc.num(e.target.value); saveState(); renderResults(); };
  document.getElementById('estimateBtn').onclick = () => {
    const est = Calc.num(s.monthlySalary) / Math.max(1, Calc.num(s.workHours));
    s.hourlyCost = Math.round(est);
    saveState();
    renderSettings();
    renderResults();
  };
}
// 原地更新各维度占比显示 —— 不重建 DOM，避免拖动滑块时节点被替换而中断拖动
function updateWeightPcts() {
  const box = document.getElementById('weights');
  const wsum = state.dims.reduce((a, d) => a + Calc.num(state.weights[d.key]), 0) || 1;
  box.querySelectorAll('.weight-row').forEach((row) => {
    const k = row.getAttribute('data-key');
    const pctEl = row.querySelector('.pct');
    if (pctEl) pctEl.textContent = Math.round((Calc.num(state.weights[k]) / wsum) * 100) + '%';
  });
}

function renderWeights() {
  const box = document.getElementById('weights');
  const wsum = state.dims.reduce((a, d) => a + Calc.num(state.weights[d.key]), 0) || 1;
  box.innerHTML = state.dims.map((d) => {
    const w = Calc.num(state.weights[d.key]);
    const pct = Math.round((w / wsum) * 100);
    return `
      <div class="weight-row" data-key="${d.key}">
        <input type="text" class="name" value="${escapeHTML(d.name)}" data-wname="${d.key}">
        <input type="range" class="slider weight-sl" min="0" max="100" step="5" value="${w}" data-wkey="${d.key}">
        <span class="pct">${pct}%</span>
        <button type="button" class="btn btn-ghost btn-sm" data-wdel="${d.key}">×</button>
      </div>`;
  }).join('');
  box.querySelectorAll('[data-wkey]').forEach((sl) => {
    sl.oninput = () => {
      state.weights[sl.dataset.wkey] = Calc.num(sl.value);
      saveState();
      updateWeightPcts();   // 原地更新占比（重建 DOM 会打断拖动）
      renderResults();
    };
  });
  box.querySelectorAll('[data-wname]').forEach((inp) => {
    inp.oninput = () => {
      const d = state.dims.find((x) => x.key === inp.dataset.wname);
      if (d) d.name = inp.value;
      saveState();
    };
  });
  box.querySelectorAll('[data-wdel]').forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.wdel;
      state.dims = state.dims.filter((d) => d.key !== key);
      delete state.weights[key];
      state.candidates.forEach((c) => { delete c.scores[key]; });
      saveState();
      renderWeights();
      renderCandidates();
      renderResults();
    };
  });
  document.getElementById('addDimBtn').onclick = () => {
    const key = 'dim' + Math.random().toString(36).slice(2, 6);
    state.dims.push({ key, name: '新维度' });
    state.weights[key] = 20;
    state.candidates.forEach((c) => { c.scores[key] = 5; });
    saveState();
    renderWeights();
    renderCandidates();
    renderResults();
  };
}
function renderCandidates() {
  const list = document.getElementById('candList');
  list.innerHTML = '';
  state.candidates.forEach((c, idx) => {
    const el = document.createElement('div');
    el.className = 'cand';
    el.innerHTML = candidateCardHTML(c, idx);
    list.appendChild(el);
    bindCandidateCard(el, c);
  });
}

function candidateCardHTML(c, idx) {
  const transportOpts = ['drive-gas', 'drive-electric', 'transit', 'mixed']
    .map((t) => `<option value="${t}" ${c.transport === t ? 'selected' : ''}>${transportLabel(t)}</option>`).join('');
  const showGas = c.transport === 'drive-gas' || c.transport === 'mixed';
  const showElec = c.transport === 'drive-electric' || c.transport === 'mixed';
  const showTransit = c.transport === 'transit' || c.transport === 'mixed';
  const showPark = c.transport !== 'transit';
  const scoreRows = state.dims.map((d) => `
    <div class="score-row">
      <span class="name">${escapeHTML(d.name)}</span>
      <input type="range" class="slider score-sl" min="1" max="10" step="1" value="${Calc.num(c.scores[d.key]) || 5}" data-dim="${d.key}">
      <span class="val">${Calc.num(c.scores[d.key]) || 5}</span>
    </div>`).join('');
  return `
    <div class="cand-head">
      <input type="text" class="cand-name" value="${escapeHTML(c.name)}" data-field="name">
      <select data-field="transport">${transportOpts}</select>
      <button type="button" class="btn btn-ghost btn-sm" data-act="dup">复制</button>
      <button type="button" class="btn btn-danger btn-sm" data-act="del">删除</button>
    </div>
    <div class="grid2">
      <div class="field"><label>房租 ¥/月</label><input type="number" data-field="rent" value="${c.rent || ''}"></div>
      <div class="field"><label>水电燃气 ¥/月</label><input type="number" data-field="utilities" value="${c.utilities || ''}"></div>
      <div class="field"><label>网费 ¥/月</label><input type="number" data-field="internet" value="${c.internet || ''}"></div>
      <div class="field"><label>物业费 ¥/月</label><input type="number" data-field="property" value="${c.property || ''}"></div>
      ${showGas ? `<div class="field"><label>油费 ¥/月</label><input type="number" data-field="gas" value="${c.gas || ''}"></div>` : ''}
      ${showElec ? `<div class="field"><label>充电费 ¥/月</label><input type="number" data-field="electric" value="${c.electric || ''}"></div>` : ''}
      ${showPark ? `<div class="field"><label>停车费(小区+公司) ¥/月</label><input type="number" data-field="parking" value="${c.parking || ''}"></div>` : ''}
      <div class="field"><label>过路费 ¥/月</label><input type="number" data-field="toll" value="${c.toll || ''}"></div>
      ${showTransit ? `<div class="field"><label>地铁/公交 ¥/月</label><input type="number" data-field="transit" value="${c.transit || ''}"></div>` : ''}
      <div class="field"><label>早高峰单程(分)</label><input type="number" data-field="commuteAM" value="${c.commuteAM || ''}"></div>
      <div class="field"><label>晚高峰单程(分)</label><input type="number" data-field="commutePM" value="${c.commutePM || ''}"></div>
      <div class="field"><label>中介费 ¥(摊销)</label><input type="number" data-field="agencyFee" value="${c.agencyFee || ''}"></div>
      <div class="field"><label>搬家费 ¥(摊销)</label><input type="number" data-field="moving" value="${c.moving || ''}"></div>
    </div>
    <div class="divider"></div>
    <div class="sub-ttl">居住质量打分（1-10）</div>
    ${scoreRows}
  `;
}

function transportLabel(t) {
  return { 'drive-gas': '开车(油)', 'drive-electric': '开车(电)', transit: '地铁+公交', mixed: '混合' }[t] || t;
}

function escapeHTML(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function bindCandidateCard(el, c) {
  el.querySelectorAll('[data-field]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const f = inp.dataset.field;
      c[f] = inp.type === 'number' ? Calc.num(inp.value) : inp.value;
      saveState();
      if (f === 'transport') renderCandidates(); // 切换交通方式要重渲染字段
      renderResults();
    });
  });
  el.querySelectorAll('[data-dim]').forEach((sl) => {
    sl.addEventListener('input', () => {
      const v = Calc.num(sl.value) || 1;
      c.scores[sl.dataset.dim] = v;
      sl.nextElementSibling.textContent = v; // 实时更新分值显示
      saveState();
      renderResults();
    });
  });
  el.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.act === 'del') {
        state.candidates = state.candidates.filter((x) => x.id !== c.id);
      } else if (btn.dataset.act === 'dup') {
        const copy = JSON.parse(JSON.stringify(c));
        copy.id = uid();
        copy.name = c.name + ' 副本';
        state.candidates.push(copy);
      }
      saveState();
      renderCandidates();
      renderResults();
    });
  });
}
function fmt(n) { return Math.round(n).toLocaleString('zh-CN'); }

function costBarHTML(bd) {
  const total = (bd.housing + bd.transit + bd.time) || 1;
  const segs = [
    ['seg-rent', bd.housing], ['seg-transit', bd.transit], ['seg-time', bd.time],
  ];
  const bars = segs.map(([cls, val]) => {
    const p = (val / total) * 100;
    if (p < 1) return ''; // 太小不显示，避免挤
    return `<i class="${cls}" style="width:${p.toFixed(1)}%">${p >= 12 ? Math.round(p) + '%' : ''}</i>`;
  }).join('');
  return `<div class="cost-bar">${bars}</div>
    <div class="legend">
      <span><span class="dot seg-rent"></span>房租 ${Math.round((bd.housing/total)*100)}%</span>
      <span><span class="dot seg-transit"></span>交通 ${Math.round((bd.transit/total)*100)}%</span>
      <span><span class="dot seg-time"></span>时间 ${Math.round((bd.time/total)*100)}%</span>
    </div>`;
}

function renderResults() {
  const bar = document.getElementById('recommendBar');
  const area = document.getElementById('resultArea');
  if (state.candidates.length === 0) {
    bar.innerHTML = '<div class="rec-empty">请添加至少一个候选房源。</div>';
    area.innerHTML = '';
    return;
  }
  const r = Calc.recommend(state.candidates, state.weights, state.settings);
  const recId = r.recommended ? r.recommended.candidate.id : null;

  if (state.candidates.length === 1) {
    bar.innerHTML = `<div class="rec-bar"><span class="rec-tag">方案</span><div class="rec-text">仅一个候选【${escapeHTML(r.recommended.candidate.name)}】，真实月成本 ¥${fmt(r.recommended.cost)}。</div></div>`;
  } else {
    bar.innerHTML = `<div class="rec-bar"><span class="rec-tag">推荐</span><div class="rec-text">${escapeHTML(r.reason)}</div></div>`;
  }

  const rows = r.sorted.map((x) => {
    const isRec = x.candidate.id === recId;
    return `<tr class="${isRec ? 'rec-row' : ''}">
      <td>${escapeHTML(x.candidate.name)}${isRec ? ' ★' : ''}</td>
      <td data-label="月租">¥${fmt(x.candidate.rent)}</td>
      <td data-label="通勤现金">¥${fmt(Calc.transitCost(x.candidate))}</td>
      <td data-label="通勤h">${(Math.round(x.hours * 10) / 10)}h</td>
      <td data-label="时间成本">¥${fmt(x.breakdown.time)}</td>
      <td data-label="质量分">${(Math.round(x.quality * 10) / 10).toFixed(1)}</td>
      <td data-label="真实成本" class="total">¥${fmt(x.cost)}</td>
      <td data-label="成本构成" class="bar-cell">${costBarHTML(x.breakdown)}</td>
    </tr>`;
  }).join('');

  area.innerHTML = `
    <table class="compare">
      <thead><tr>
        <th>候选</th><th>月租</th><th>通勤现金</th><th>通勤h</th><th>时间成本</th><th>质量分</th><th>真实成本</th><th>成本构成</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function addCandidate() {
  state.candidates.push(exampleCandidate('候选 ' + (state.candidates.length + 1), {}));
  saveState();
  renderCandidates();
  renderResults();
}

function resetAll() {
  if (!confirm('清空所有候选与设置，恢复默认？此操作不可撤销')) return;
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
  state = defaultState();
  state.candidates = [
    exampleCandidate('现住的', {}),
    exampleCandidate('近的(公司附近)', { rent: 4400, parking: 300, gas: 400, commuteAM: 20, commutePM: 25, scores: { space: 5, light: 6, quiet: 6, decor: 7, community: 6 } }),
    exampleCandidate('远的(郊区)', { rent: 2800, parking: 500, gas: 1200, commuteAM: 70, commutePM: 95, scores: { space: 9, light: 8, quiet: 8, decor: 7, community: 8 } }),
  ];
  render();
}
document.getElementById('resetBtn').addEventListener('click', resetAll);

document.getElementById('addCandBtn').addEventListener('click', addCandidate);

// 首次使用注入示例（用户的真实场景）
if (state.candidates.length === 0) {
  state.candidates = [
    exampleCandidate('现住的', {}),
    exampleCandidate('近的(公司附近)', { rent: 4400, parking: 300, gas: 400, commuteAM: 20, commutePM: 25, scores: { space: 5, light: 6, quiet: 6, decor: 7, community: 6 } }),
    exampleCandidate('远的(郊区)', { rent: 2800, parking: 500, gas: 1200, commuteAM: 70, commutePM: 95, scores: { space: 9, light: 8, quiet: 8, decor: 7, community: 8 } }),
  ];
  saveState();
}

render();
