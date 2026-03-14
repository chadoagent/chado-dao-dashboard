/* === Chado DAO Swarm — rekt.news style frontend === */

const STORAGE_KEY = 'chado_recent_analyses';
const MAX_RECENT = 20;

let isAnalyzing = false;

// Mock proposal data
const MOCK_PROPOSALS = [
  {
    id: 'crv-gauge-001',
    protocol: 'Curve',
    platform: 'Aragon',
    title: 'Add crvUSD/USDT gauge to Ethereum mainnet',
    date: '2026-03-10',
    status: 'Active',
    recommendation: 'FOR',
    confidence: 87,
    rationale: 'Strong liquidity incentive alignment. Adding this gauge diversifies crvUSD paired liquidity beyond USDC. On-chain vote via veCRV with 68% support at current snapshot.',
    risk: 'Low',
    forumComments: 42,
    forumUrl: 'https://gov.curve.fi'
  },
  {
    id: 'crv-param-002',
    protocol: 'Curve',
    platform: 'Aragon',
    title: 'Increase A parameter for tricrypto-crvUSD pool from 400 to 1200',
    date: '2026-03-08',
    status: 'Passed',
    recommendation: 'FOR',
    confidence: 92,
    rationale: 'Parameter change backed by extensive simulation data. Higher A improves capital efficiency for this pool type. Low risk \u2014 similar change was successful for tricrypto2. veCRV on-chain vote passed with 94% approval.',
    risk: 'Low',
    forumComments: 28,
    forumUrl: 'https://gov.curve.fi'
  },
  {
    id: 'cvx-treasury-001',
    protocol: 'Convex',
    platform: 'Snapshot',
    title: 'Allocate 500K CVX from treasury for vlCVX incentive program',
    date: '2026-03-09',
    status: 'Active',
    recommendation: 'AGAINST',
    confidence: 71,
    rationale: 'Treasury allocation too aggressive given current CVX price. 500K CVX represents ~4% of remaining treasury. Incentive program ROI unclear \u2014 previous programs showed diminishing returns.',
    risk: 'High',
    forumComments: 67,
    forumUrl: 'https://vote.convexfinance.com'
  },
  {
    id: 'sdt-emission-001',
    protocol: 'StakeDAO',
    platform: 'Snapshot',
    title: 'Reduce SDT emissions by 15% starting epoch 48',
    date: '2026-03-07',
    status: 'Passed',
    recommendation: 'FOR',
    confidence: 84,
    rationale: 'Emission reduction is healthy for long-term token economics. veSDT holders benefit from reduced sell pressure. 15% reduction is conservative and aligns with declining gauge utilization.',
    risk: 'Medium',
    forumComments: 19,
    forumUrl: 'https://snapshot.org/#/stakedao.eth'
  },
  {
    id: 'uni-fee-001',
    protocol: 'Uniswap',
    platform: 'Tally',
    title: 'Activate protocol fee switch \u2014 10% of LP fees to DAO treasury',
    date: '2026-03-11',
    status: 'Active',
    recommendation: 'ABSTAIN',
    confidence: 55,
    rationale: 'Highly contentious proposal. Fee switch could generate $40M+ annually but may drive LPs to competitors. Legal uncertainty remains unresolved. Both sides present valid arguments.',
    risk: 'High',
    forumComments: 312,
    forumUrl: 'https://gov.uniswap.org'
  },
  {
    id: 'ens-budget-001',
    protocol: 'ENS',
    platform: 'Tally',
    title: 'Q2 2026 Working Group Budget: $4.2M across 4 streams',
    date: '2026-03-06',
    status: 'Passed',
    recommendation: 'FOR',
    confidence: 78,
    rationale: 'Budget is in line with Q1 spending. Ecosystem WG shows strong deliverables. Meta-Governance WG overhead slightly high but justified by cross-DAO coordination efforts.',
    risk: 'Low',
    forumComments: 89,
    forumUrl: 'https://discuss.ens.domains'
  }
];

// ---- Init ----
document.addEventListener('DOMContentLoaded', () => {
  renderMockProposals();
  fetchAgentStatus();
  renderRecentList();
  setInterval(fetchAgentStatus, 30000);

  document.getElementById('analyzeForm').addEventListener('submit', handleAnalyze);
});

// ---- Mock Proposals Feed ----
function renderMockProposals() {
  const feed = document.getElementById('proposalFeed');
  if (!feed) return;

  const html = MOCK_PROPOSALS.map((p, i) => {
    const recClass = 'rec-' + p.recommendation.toLowerCase();
    const riskClass = 'risk-' + p.risk.toLowerCase();
    const platformClass = 'tag-' + p.platform.toLowerCase();
    const statusClass = 'tag-' + p.status.toLowerCase();

    const card = `<article class="proposal-card">
  <div class="card-meta">
    <span class="tag ${platformClass}">${escapeHtml(p.platform)}</span>
    <span class="tag ${statusClass}">${escapeHtml(p.status)}</span>
    <span>${escapeHtml(p.protocol)}</span>
    <span>${escapeHtml(p.date)}</span>
  </div>
  <h2 class="card-title"><a href="#">${escapeHtml(p.title)}</a></h2>
  <p class="card-body">${escapeHtml(p.rationale)}</p>
  <div class="card-footer">
    <span class="card-recommendation ${recClass}">AI: ${p.recommendation} (${p.confidence}%)</span>
    <span class="card-stats">
      <span class="${riskClass}">Risk: ${p.risk}</span>
      <span>${p.forumComments} forum comments</span>
    </span>
  </div>
  <div class="card-footer" style="margin-top:8px">
    <a href="${escapeHtml(p.forumUrl)}" class="analyze-link" target="_blank">FORUM DISCUSSION</a>
    <a href="#" class="analyze-link" onclick="analyzeProposal('${p.id}');return false;">ANALYZE &rarr;</a>
  </div>
</article>`;

    const divider = (i < MOCK_PROPOSALS.length - 1) ? '<div class="card-divider">* * *</div>' : '';
    return card + divider;
  }).join('\n');

  feed.innerHTML = html;
}

function analyzeProposal(id) {
  const p = MOCK_PROPOSALS.find(m => m.id === id);
  if (!p) return;

  const input = document.getElementById('proposalUrl');
  input.value = 'mock://' + p.protocol.toLowerCase() + '/' + p.id;
  input.focus();

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---- Agent Status ----
async function fetchAgentStatus() {
  try {
    const resp = await fetch('/api/v1/status');
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    updateAgentDots(data.agents || {});
    updateAgentCards(data.agents || {});
  } catch (err) {
    console.warn('Status fetch failed:', err.message);
    document.querySelectorAll('.dot').forEach(d => {
      d.className = 'dot error';
    });
  }
}

function updateAgentDots(agents) {
  const dotGroups = document.querySelectorAll('#agentDots .dot-group');
  const keys = ['orchestrator', 'proposal_analyzer', 'impact_simulator', 'recommender'];

  keys.forEach((key, i) => {
    if (i >= dotGroups.length) return;
    const dot = dotGroups[i].querySelector('.dot');
    const status = agents[key] || 'unknown';
    dot.className = 'dot ' + statusToClass(status);
  });
}

function updateAgentCards(agents) {
  Object.entries(agents).forEach(([key, status]) => {
    const el = document.getElementById('status-' + key);
    if (!el) return;
    el.textContent = status;
    el.className = 'agent-status ' + statusToClass(status);
  });
}

function statusToClass(status) {
  if (status === 'ready') return 'ready';
  if (typeof status === 'string' && (status.includes('no_api_key') || status.includes('fallback'))) return 'degraded';
  if (status === 'error' || status === 'unknown') return 'error';
  return 'ready';
}

// ---- Analyze ----
async function handleAnalyze(e) {
  e.preventDefault();
  if (isAnalyzing) return;

  const url = document.getElementById('proposalUrl').value.trim();
  const textEl = document.getElementById('proposalText');
  const text = textEl ? textEl.value.trim() : '';

  if (!url && !text) {
    shakeButton();
    return;
  }

  isAnalyzing = true;
  showLoading(true);
  showPipeline(true);
  hideResults();

  const pipelineTimer = simulatePipeline();

  try {
    const resp = await fetch('/api/v1/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        protocol: 'curve',
        proposal_url: url || null,
        proposal_text: text || null,
      }),
    });

    clearInterval(pipelineTimer);
    completePipeline();

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.detail || 'API error: ' + resp.status);
    }

    const data = await resp.json();
    displayResults(data);
    saveToHistory(data, url, text);

  } catch (err) {
    clearInterval(pipelineTimer);
    showError(err.message || 'Unknown error occurred');
  } finally {
    isAnalyzing = false;
    showLoading(false);
  }
}

function shakeButton() {
  const btn = document.getElementById('analyzeBtn');
  btn.style.animation = 'shake 0.4s ease';
  setTimeout(() => btn.style.animation = '', 400);
  if (!document.getElementById('shakeStyle')) {
    const style = document.createElement('style');
    style.id = 'shakeStyle';
    style.textContent = '@keyframes shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-6px)} 75%{transform:translateX(6px)} }';
    document.head.appendChild(style);
  }
}

function showLoading(show) {
  const btn = document.getElementById('analyzeBtn');
  const content = btn.querySelector('.btn-text');
  const loading = btn.querySelector('.btn-loading');
  content.style.display = show ? 'none' : 'inline-flex';
  loading.style.display = show ? 'inline-flex' : 'none';
  btn.disabled = show;
}

// ---- Pipeline Animation ----
function showPipeline(show) {
  const el = document.getElementById('pipeline');
  el.style.display = show ? 'block' : 'none';
  document.querySelectorAll('.pipeline-step').forEach(s => {
    s.classList.remove('active', 'done');
  });
}

function simulatePipeline() {
  const steps = ['step-analyzer', 'step-simulator', 'step-recommender'];
  let idx = 0;
  document.getElementById(steps[0]).classList.add('active');

  return setInterval(() => {
    if (idx < steps.length) {
      document.getElementById(steps[idx]).classList.remove('active');
      document.getElementById(steps[idx]).classList.add('done');
      idx++;
      if (idx < steps.length) {
        document.getElementById(steps[idx]).classList.add('active');
      }
    }
  }, 3000);
}

function completePipeline() {
  document.querySelectorAll('.pipeline-step').forEach(s => {
    s.classList.remove('active');
    s.classList.add('done');
  });
}

// ---- Display Results ----
function displayResults(data) {
  const analysis = data.analysis || {};
  const rec = (data.recommendation || 'abstain').toLowerCase();
  const confidence = (data.confidence || 0) * 100;

  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('errorState').style.display = 'none';
  document.getElementById('resultsContent').style.display = 'block';

  // Recommendation badge
  const badge = document.getElementById('recBadge');
  badge.textContent = rec.toUpperCase();
  badge.className = 'rec-badge ' + rec;

  // Confidence bar
  const confFill = document.getElementById('confidenceFill');
  const confValue = document.getElementById('confidenceValue');
  setTimeout(() => { confFill.style.width = confidence + '%'; }, 100);
  confValue.textContent = confidence.toFixed(0) + '%';

  // Risk bar
  const riskScore = analysis.risk_score || 0;
  const riskFill = document.getElementById('riskFill');
  const riskValue = document.getElementById('riskValue');
  setTimeout(() => { riskFill.style.width = (riskScore * 100) + '%'; }, 200);
  riskFill.style.background = riskScore >= 0.7 ? 'var(--red)'
    : riskScore >= 0.4 ? 'var(--yellow)' : 'var(--accent)';
  riskValue.textContent = riskScore.toFixed(2);

  // Rationale
  document.getElementById('rationale').textContent = analysis.rationale || 'No rationale provided.';

  // Metrics
  const treasuryImpact = analysis.treasury_impact_usd || 0;
  document.getElementById('treasuryImpact').textContent = treasuryImpact > 0
    ? '$' + formatNumber(treasuryImpact) : '$0';

  const quorum = analysis.quorum_met;
  const quorumEl = document.getElementById('quorumStatus');
  if (quorum === true) {
    quorumEl.textContent = 'MET';
    quorumEl.style.color = 'var(--accent)';
  } else if (quorum === false) {
    quorumEl.textContent = 'NOT MET';
    quorumEl.style.color = 'var(--red)';
  } else {
    quorumEl.textContent = 'N/A';
    quorumEl.style.color = 'var(--text-dim)';
  }

  document.getElementById('totalVP').textContent = formatNumber(
    analysis.vote_distribution
      ? Object.values(analysis.vote_distribution).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0) > 100
        ? 0 : 0
      : 0
  ) || '--';

  const pools = analysis.affected_pools || [];
  document.getElementById('poolCount').textContent = pools.length;

  renderVoteBars(analysis.vote_distribution || {});
  renderTagList('risksList', analysis.key_risks || []);
  renderTagList('benefitsList', analysis.key_benefits || []);

  // Parameter changes
  const params = analysis.parameters_changed || [];
  const paramsSection = document.getElementById('paramsSection');
  if (params.length > 0) {
    paramsSection.style.display = 'block';
    const tbody = document.getElementById('paramsBody');
    tbody.innerHTML = params.map(p =>
      '<tr><td>' + escapeHtml(p.parameter || '') + '</td><td>' +
      escapeHtml(p.old_value || '--') + '</td><td>' +
      escapeHtml(p.new_value || '--') + '</td></tr>'
    ).join('');
  } else {
    paramsSection.style.display = 'none';
  }

  document.getElementById('execLogId').textContent = data.execution_log_id || '--';

  // Scroll to results
  document.getElementById('resultsPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderVoteBars(dist) {
  const container = document.getElementById('voteBars');
  container.innerHTML = '';

  const standardKeys = ['for', 'against', 'abstain'];
  const allKeys = [...standardKeys, ...Object.keys(dist).filter(k => !standardKeys.includes(k))];
  const seen = new Set();

  allKeys.forEach(key => {
    if (seen.has(key) || !(key in dist)) return;
    seen.add(key);

    const pct = dist[key] || 0;
    const barClass = standardKeys.includes(key) ? key : 'other';

    const row = document.createElement('div');
    row.className = 'vote-row';
    row.innerHTML =
      '<span class="vote-label">' + escapeHtml(key) + '</span>' +
      '<div class="vote-bar-track"><div class="vote-bar-fill ' + barClass + '" style="width:0%"></div></div>' +
      '<span class="vote-pct">' + pct.toFixed(1) + '%</span>';
    container.appendChild(row);

    setTimeout(() => {
      row.querySelector('.vote-bar-fill').style.width = Math.min(pct, 100) + '%';
    }, 300);
  });
}

function renderTagList(id, items) {
  const ul = document.getElementById(id);
  if (items.length === 0) {
    ul.innerHTML = '<li style="color:var(--text-dark);border-left-color:var(--text-dark)">None identified</li>';
    return;
  }
  ul.innerHTML = items.map(item => '<li>' + escapeHtml(item) + '</li>').join('');
}

function hideResults() {
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('resultsContent').style.display = 'none';
  document.getElementById('errorState').style.display = 'none';
}

function showError(message) {
  document.getElementById('emptyState').style.display = 'none';
  document.getElementById('resultsContent').style.display = 'none';
  document.getElementById('errorState').style.display = 'flex';
  document.getElementById('errorMessage').textContent = message;
}

function resetUI() {
  document.getElementById('emptyState').style.display = 'block';
  document.getElementById('resultsContent').style.display = 'none';
  document.getElementById('errorState').style.display = 'none';
  showPipeline(false);
}

// ---- History (localStorage) ----
function saveToHistory(data, url, text) {
  const history = getHistory();
  const analysis = data.analysis || {};

  const entry = {
    id: data.execution_log_id || Date.now().toString(),
    timestamp: new Date().toISOString(),
    title: analysis.summary
      ? analysis.summary.slice(0, 80)
      : (url || (text ? text.slice(0, 80) : 'Untitled')),
    recommendation: data.recommendation || 'abstain',
    confidence: data.confidence || 0,
    risk_score: analysis.risk_score || 0,
    url: url || null,
    fullData: data,
  };

  history.unshift(entry);
  if (history.length > MAX_RECENT) history.pop();

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch (e) {
    console.warn('localStorage save failed:', e);
  }

  renderRecentList();
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function renderRecentList() {
  const list = document.getElementById('recentList');
  const history = getHistory();

  if (history.length === 0) {
    list.innerHTML = '<div class="empty-recent">No analyses yet. Submit a proposal to get started.</div>';
    return;
  }

  list.innerHTML = history.map((entry, idx) =>
    '<div class="recent-item" onclick="recallAnalysis(' + idx + ')">' +
      '<div class="recent-rec ' + entry.recommendation + '">' + entry.recommendation.slice(0, 3).toUpperCase() + '</div>' +
      '<div class="recent-info">' +
        '<div class="recent-title">' + escapeHtml(entry.title) + '</div>' +
        '<div class="recent-meta">' +
          '<span>Confidence: ' + (entry.confidence * 100).toFixed(0) + '%</span>' +
          '<span>Risk: ' + (entry.risk_score || 0).toFixed(2) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="recent-time">' + formatTime(entry.timestamp) + '</div>' +
    '</div>'
  ).join('');
}

function recallAnalysis(idx) {
  const history = getHistory();
  const entry = history[idx];
  if (!entry || !entry.fullData) return;

  displayResults(entry.fullData);
  showPipeline(false);
  document.getElementById('resultsPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---- Tabs ----
function switchTab(tabEl) {
  document.querySelectorAll('.section-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => {
    c.classList.remove('active');
    c.style.display = 'none';
  });

  tabEl.classList.add('active');
  const target = document.getElementById('tab-' + tabEl.dataset.tab);
  target.classList.add('active');
  target.style.display = 'block';
}

// ---- Utils ----
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatNumber(num) {
  if (num >= 1e9) return (num / 1e9).toFixed(1) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
  return num.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function formatTime(isoString) {
  const d = new Date(isoString);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return diffMin + 'm ago';
  if (diffHr < 24) return diffHr + 'h ago';
  if (diffDay < 7) return diffDay + 'd ago';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
