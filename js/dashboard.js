export function renderDashboard(decks) {
    const summaryGrid = document.getElementById('statsSummaryGrid');
    const filterSelect = document.getElementById('chartDeckFilter');
    const chartContainer = document.getElementById('scoreChartContainer');
    const tableWrap = document.getElementById('deckStatsTable');

    const totalCompletions = decks.reduce((sum, d) => sum + (d.stats?.completedCount || 0), 0);
    const totalWrong = decks.reduce((sum, d) => sum + (d.stats?.wrongIds?.length || 0), 0);
    const allScores = decks.flatMap((d) => (d.stats?.scoreHistory || []).map((h) => h.score));
    const avgScore = allScores.length
        ? (allScores.reduce((a, b) => a + b, 0) / allScores.length).toFixed(2)
        : '—';

    summaryGrid.innerHTML = `
    <div class="stat-tile">
      <div class="stat-label">Tổng số lần hoàn thành</div>
      <div class="stat-value" style="color: var(--accent)">${totalCompletions}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-label">Số bộ đề hiện có</div>
      <div class="stat-value">${decks.length}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-label">Điểm trung bình</div>
      <div class="stat-value">${avgScore}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-label">Câu sai cần ôn lại</div>
      <div class="stat-value">${totalWrong}</div>
    </div>
  `;

    // Populate Filter
    const currentFilter = filterSelect.value || 'all';
    filterSelect.innerHTML = `<option value="all">Tất cả bộ đề</option>` +
        decks.map((d) => `<option value="${d.id}">${escapeHtml(d.title)}</option>`).join('');
    filterSelect.value = decks.some((d) => d.id === currentFilter) ? currentFilter : 'all';

    const drawChart = () => {
        const selectedId = filterSelect.value;
        const points = decks
            .filter((d) => selectedId === 'all' || d.id === selectedId)
            .flatMap((d) =>
                (d.stats?.scoreHistory || []).map((h) => ({ ...h, deckTitle: d.title }))
            )
            .sort((a, b) => a.date - b.date)
            .slice(-30);

        renderLineChart(chartContainer, points);
    };

    filterSelect.onchange = drawChart;
    drawChart();

    // Stats table per deck
    if (!decks.length) {
        tableWrap.innerHTML = `<p class="hint">Chưa có bộ đề nào.</p>`;
        return;
    }

    tableWrap.innerHTML = `
    <table class="stats-table">
      <thead>
        <tr>
          <th>Bộ đề</th>
          <th>Số câu</th>
          <th>Số lần hoàn thành</th>
          <th>Điểm gần nhất</th>
          <th>Câu sai cần ôn</th>
        </tr>
      </thead>
      <tbody>
        ${decks.map((d) => {
        const hist = d.stats?.scoreHistory || [];
        const latest = hist.length ? `${hist[hist.length - 1].score}/10` : '—';
        return `
            <tr>
              <td><strong>${escapeHtml(d.title)}</strong></td>
              <td>${d.questions.length}</td>
              <td><strong>${d.stats?.completedCount || 0}</strong></td>
              <td>${latest}</td>
              <td>${d.stats?.wrongIds?.length || 0}</td>
            </tr>
          `;
    }).join('')}
      </tbody>
    </table>
  `;
}

function renderLineChart(container, points) {
    if (!points.length) {
        container.innerHTML = `
      <div class="empty-state" style="padding: 36px 16px;">
        Chưa có dữ liệu điểm số. Hãy hoàn thành 1 lượt Ôn tập hoặc Thi thử toàn bộ bộ đề để xem đồ thị.
      </div>
    `;
        return;
    }

    const width = 760;
    const height = 240;
    const pad = { top: 20, right: 20, bottom: 32, left: 36 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;

    const xFor = (i) =>
        points.length === 1 ? pad.left + innerW / 2 : pad.left + (i / (points.length - 1)) * innerW;
    const yFor = (score) => pad.top + innerH - (Math.min(10, Math.max(0, score)) / 10) * innerH;

    const coords = points.map((p, i) => ({ x: xFor(i), y: yFor(p.score), ...p }));
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(pad.top + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(pad.top + innerH).toFixed(1)} Z`
        : '';

    const gridVals = [0, 2.5, 5, 7.5, 10];
    const gridLines = gridVals.map((val) => {
        const y = yFor(val);
        return `
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="var(--border)" stroke-dasharray="4 4" />
      <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11">${val}</text>
    `;
    }).join('');

    const dots = coords.map((c, idx) => `
    <g class="chart-point-group" data-idx="${idx}" style="cursor:pointer;">
      <circle cx="${c.x}" cy="${c.y}" r="14" fill="transparent" />
      <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5" />
    </g>
  `).join('');

    container.innerHTML = `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${areaPath ? `<path d="${areaPath}" fill="url(#scoreAreaGrad)" />` : ''}
      ${coords.length > 1 ? `<path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${dots}
      <text x="${pad.left}" y="${height - 8}" fill="var(--text-muted)" font-size="11">Lần 1</text>
      <text x="${width - pad.right}" y="${height - 8}" text-anchor="end" fill="var(--text-muted)" font-size="11">Gần nhất (#${coords.length})</text>
    </svg>
    <div id="chartTooltip" class="chart-tooltip hidden"></div>
  `;

    const tooltip = container.querySelector('#chartTooltip');
    const svg = container.querySelector('.chart-svg');

    container.querySelectorAll('.chart-point-group').forEach((g) => {
        const showTip = () => {
            const c = coords[Number(g.dataset.idx)];
            const rect = svg.getBoundingClientRect();
            const leftPx = (c.x / width) * rect.width;
            const topPx = (c.y / height) * rect.height;
            const dateStr = new Date(c.date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
            const modeName = c.mode === 'exam' ? 'Thi thử' : 'Ôn tập';

            tooltip.innerHTML = `
        <strong>${escapeHtml(c.deckTitle)}</strong><br>
        Điểm: <strong>${c.score}/10</strong> (${c.correct}/${c.total} câu)<br>
        <span style="color:var(--text-muted)">${modeName} • ${dateStr}</span>
      `;
            tooltip.style.left = `${leftPx}px`;
            tooltip.style.top = `${topPx}px`;
            tooltip.classList.remove('hidden');
        };
        g.addEventListener('mouseenter', showTip);
        g.addEventListener('click', showTip);
        g.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));
    });
}

function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}