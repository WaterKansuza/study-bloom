import {
    getAllDecks,
    saveDeck,
    deleteDeck,
    syncDefaultDecks,
    exportAllBackup,
    importBackup
} from './db.js';
import {
    extractTextFromDocx,
    parseWithPreset,
    parseWithCustomRegex,
    parseJsonDeck,
    buildAiRegexPrompt
} from './parser.js';
import { renderRichContent } from './renderer.js';
import { QuizController } from './quiz.js';
import { renderDashboard } from './dashboard.js';

let decksCache = [];
let pendingParsedQuestions = [];
let currentViewName = 'decks';
let viewSwitchTimer = null;

const quiz = new QuizController(document.getElementById('view-quiz'), {
    onExit: async () => {
        await refreshDecks();
        switchView('decks');
    },
    onToast: showToast
});

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', async () => {
    registerServiceWorker();
    setupOfflineIndicator();
    setupThemeToggle();
    setupNavigation();
    setupPillObservers();
    setupImportHandlers();
    setupBackupModal();

    await syncDefaultDecks(false);
    await refreshDecks();
});

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !reloaded) {
            reloaded = true;
            window.location.reload();
        }
    });

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => { }))
        .catch(() => { });
}

function setupOfflineIndicator() {
    const badge = document.getElementById('offlineBadge');
    const update = () => badge.classList.toggle('hidden', navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
}

// ---------- Apple Circular Ripple Dark/Light Toggle ----------
function setupThemeToggle() {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    let isSwitching = false;

    btn.addEventListener('click', (e) => {
        if (isSwitching) return;
        const current = document.documentElement.getAttribute('data-theme') || 'dark';
        const next = current === 'dark' ? 'light' : 'dark';

        const applyTheme = () => {
            document.documentElement.setAttribute('data-theme', next);
            localStorage.setItem('sb_theme', next);
            document.getElementById('metaThemeColor')?.setAttribute(
                'content',
                next === 'dark' ? '#1F1E1B' : '#F5F4EF'
            );
        };

        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (typeof document.startViewTransition !== 'function' || prefersReduced) {
            document.documentElement.classList.add('theme-transitioning');
            applyTheme();
            setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 450);
            return;
        }

        isSwitching = true;
        const rect = btn.getBoundingClientRect();
        const isPointer = e.detail !== 0 && typeof e.clientX === 'number';
        const x = isPointer ? e.clientX : rect.left + rect.width / 2;
        const y = isPointer ? e.clientY : rect.top + rect.height / 2;
        const endRadius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
        );

        try {
            document.documentElement.classList.add('vt-active');
            const transition = document.startViewTransition(() => {
                applyTheme();
            });

            transition.ready
                .then(() => {
                    document.documentElement.animate(
                        {
                            clipPath: [
                                `circle(0px at ${x}px ${y}px)`,
                                `circle(${endRadius}px at ${x}px ${y}px)`
                            ]
                        },
                        {
                            duration: 520,
                            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                            pseudoElement: '::view-transition-new(root)'
                        }
                    );
                })
                .catch(() => { });

            transition.finished.finally(() => {
                document.documentElement.classList.remove('vt-active');
                isSwitching = false;
            });
        } catch {
            document.documentElement.classList.remove('vt-active');
            applyTheme();
            isSwitching = false;
        }
    });
}

// ---------- Apple Sliding Pill Helpers ----------
function movePillIndicator(indicator, targetBtn, instant = false) {
    if (!indicator) return;
    if (!targetBtn || !targetBtn.offsetWidth) {
        indicator.style.opacity = '0';
        return;
    }
    indicator.style.opacity = '1';
    if (instant) {
        indicator.style.transition = 'none';
    }
    indicator.style.width = `${targetBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${targetBtn.offsetLeft}px)`;
    if (instant) {
        void indicator.offsetWidth;
        indicator.style.transition = '';
    }
}

function syncMainNavIndicator(instant = false) {
    const active = document.querySelector('#mainNavPills .nav-pill.active');
    movePillIndicator(document.getElementById('mainNavIndicator'), active, instant);
}

function syncImportSegIndicator(instant = false) {
    const active = document.querySelector('#importSegmentedControl .seg-btn.active');
    movePillIndicator(document.getElementById('importSegIndicator'), active, instant);
}

function setupPillObservers() {
    syncMainNavIndicator(true);
    syncImportSegIndicator(true);

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            syncMainNavIndicator(true);
            syncImportSegIndicator(true);
        });
    }

    window.addEventListener('resize', () => {
        syncMainNavIndicator(true);
        syncImportSegIndicator(true);
    });

    if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => {
            syncMainNavIndicator(true);
            syncImportSegIndicator(true);
        });
        const nav = document.getElementById('mainNavPills');
        const seg = document.getElementById('importSegmentedControl');
        if (nav) ro.observe(nav);
        if (seg) ro.observe(seg);
    }
}

// ---------- Navigation & Smooth View Fade + Nâng Nhẹ ----------
function setupNavigation() {
    document.querySelectorAll('.nav-pill').forEach((btn) => {
        btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.getElementById('brandHome').addEventListener('click', (e) => {
        e.preventDefault();
        quiz.cleanup();
        switchView('decks');
    });
    document.getElementById('goImportBtn').addEventListener('click', () => switchView('import'));
}

function switchView(viewName) {
    if (viewName !== 'quiz') quiz.cleanup();

    document.body.classList.toggle('in-quiz', viewName === 'quiz');

    document.querySelectorAll('.nav-pill').forEach((p) => {
        p.classList.toggle('active', p.dataset.view === viewName);
    });
    if (viewName !== 'quiz') {
        syncMainNavIndicator(false);
    }

    if (viewName === currentViewName) {
        if (viewName === 'dashboard') renderDashboard(decksCache);
        return;
    }

    if (viewSwitchTimer) {
        clearTimeout(viewSwitchTimer);
        viewSwitchTimer = null;
    }

    const oldView = document.getElementById(`view-${currentViewName}`);
    const newView = document.getElementById(`view-${viewName}`);
    currentViewName = viewName;

    const activateTarget = () => {
        document.querySelectorAll('.view').forEach((v) => {
            if (v !== newView) {
                v.classList.remove('active', 'is-visible');
            }
        });
        if (!newView) return;
        newView.classList.add('active');
        void newView.offsetWidth;
        newView.classList.add('is-visible');

        if (viewName === 'import') {
            syncImportSegIndicator(true);
        } else if (viewName === 'dashboard') {
            renderDashboard(decksCache);
        }
    };

    if (oldView && oldView !== newView) {
        oldView.classList.remove('is-visible');
        viewSwitchTimer = setTimeout(() => {
            oldView.classList.remove('active');
            activateTarget();
            viewSwitchTimer = null;
        }, 180);
    } else {
        activateTarget();
    }
}

// ---------- Decks List ----------
async function refreshDecks() {
    decksCache = await getAllDecks();
    renderDecksGrid();
    renderDashboard(decksCache);
}

function renderDecksGrid() {
    const grid = document.getElementById('decksGrid');
    if (!decksCache.length) {
        grid.innerHTML = `
      <div class="empty-state">
        <p style="font-size:1.05rem; color:var(--text); font-weight:600;">Chưa có bộ đề nào</p>
        <p style="margin-top:6px;">Hãy thêm bộ đề mới từ file Word/JSON hoặc khôi phục bộ đề mặc định.</p>
      </div>
    `;
        return;
    }

    grid.innerHTML = '';
    decksCache.forEach((deck) => {
        const wrongCount = deck.stats?.wrongIds?.length || 0;
        const completed = deck.stats?.completedCount || 0;
        const card = document.createElement('div');
        card.className = 'deck-card';
        card.innerHTML = `
      <div>
        <div class="deck-top">
          <span class="deck-badge">${deck.source === 'default' ? 'Mặc định' : 'Tự nhập'}</span>
          <span class="deck-badge">${deck.questions.length} câu</span>
        </div>
        <h3 class="deck-title">${escapeHtml(deck.title)}</h3>
        <div class="deck-meta">
          <span>✓ Hoàn thành: <strong>${completed}</strong> lần</span>
          ${wrongCount > 0 ? `<span style="color:var(--accent)">• ${wrongCount} câu sai</span>` : ''}
        </div>
      </div>

      <div class="deck-actions">
        <div class="deck-actions-row">
          <button class="btn btn-primary btn-sm practice-btn" type="button">Ôn tập</button>
          <button class="btn btn-secondary btn-sm exam-btn" type="button">Thi thử</button>
        </div>
        ${wrongCount > 0 ? `<button class="btn btn-ghost btn-sm retry-wrong-btn" type="button">Làm lại ${wrongCount} câu sai</button>` : ''}
        <div class="deck-footer-tools">
          <button class="link-btn export-json-btn" type="button">Xuất JSON</button>
          <button class="btn btn-danger-ghost btn-sm delete-deck-btn" type="button">Xóa bộ đề</button>
        </div>
      </div>
    `;

        card.querySelector('.practice-btn').addEventListener('click', () => {
            switchView('quiz');
            quiz.start({ deck, mode: 'practice' });
        });

        card.querySelector('.exam-btn').addEventListener('click', () => openExamModal(deck));

        const retryBtn = card.querySelector('.retry-wrong-btn');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => {
                switchView('quiz');
                quiz.start({ deck, mode: 'practice', retryOnly: true });
            });
        }

        card.querySelector('.export-json-btn').addEventListener('click', () => {
            const payload = {
                title: deck.title,
                questions: deck.questions.map(({ question, options, answer }) => ({ question, options, answer }))
            };
            downloadFile(`${slugify(deck.title)}.json`, JSON.stringify(payload, null, 2));
        });

        card.querySelector('.delete-deck-btn').addEventListener('click', async () => {
            await deleteDeck(deck.id);
            await refreshDecks();
            showToast(`Đã xóa "${deck.title}"`);
        });

        grid.appendChild(card);
    });
}

function openExamModal(deck) {
    const suggestedMins = Math.max(5, Math.ceil(deck.questions.length * 0.75));
    openModal(`
    <h3>Cài đặt Thi thử</h3>
    <p class="subtitle">${escapeHtml(deck.title)} (${deck.questions.length} câu)</p>
    <div class="form-group">
      <label for="examMinutesInput">Thời gian làm bài (phút, nhập 0 nếu không giới hạn)</label>
      <input type="number" id="examMinutesInput" class="input" min="0" max="240" value="${suggestedMins}" />
    </div>
    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button class="btn btn-ghost" id="closeModalBtn" type="button">Hủy</button>
      <button class="btn btn-primary" id="startExamNowBtn" type="button">Bắt đầu thi</button>
    </div>
  `);

    document.getElementById('closeModalBtn').onclick = closeModal;
    document.getElementById('startExamNowBtn').onclick = () => {
        const mins = Math.max(0, Number(document.getElementById('examMinutesInput').value) || 0);
        closeModal();
        switchView('quiz');
        quiz.start({ deck, mode: 'exam', timeLimitMinutes: mins });
    };
}

// ---------- Import Handlers ----------
function setupImportHandlers() {
    let importTabTimer = null;

    document.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetKey = btn.dataset.importTab;
            const targetPanel = document.getElementById(`import-tab-${targetKey}`);
            const activePanel = document.querySelector('.import-panel.active');

            document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
            syncImportSegIndicator(false);

            if (activePanel === targetPanel) return;
            if (importTabTimer) clearTimeout(importTabTimer);

            const showTarget = () => {
                document.querySelectorAll('.import-panel').forEach((p) => {
                    if (p !== targetPanel) p.classList.remove('active', 'is-visible');
                });
                targetPanel.classList.add('active');
                void targetPanel.offsetWidth;
                targetPanel.classList.add('is-visible');
            };

            if (activePanel) {
                activePanel.classList.remove('is-visible');
                importTabTimer = setTimeout(() => {
                    activePanel.classList.remove('active');
                    showTarget();
                }, 160);
            } else {
                showTarget();
            }
        });
    });

    // Smooth Accordion cho Custom Regex
    const presetSelect = document.getElementById('presetSelect');
    const advBox = document.getElementById('advancedRegexBox');
    presetSelect.addEventListener('change', () => {
        advBox.classList.toggle('is-open', presetSelect.value === 'custom-regex');
    });

    document.getElementById('copyAiPromptBtn').addEventListener('click', async () => {
        const raw = document.getElementById('rawTextInput').value;
        const prompt = buildAiRegexPrompt(raw);
        try {
            await navigator.clipboard.writeText(prompt);
            showToast('Đã copy Prompt! Dán vào ChatGPT/Claude để lấy Regex.');
        } catch {
            showToast('Không thể tự copy, trình duyệt không cấp quyền clipboard.');
        }
    });

    setupDropzone('wordDropzone', 'wordFileInput', async (file) => {
        try {
            if (!document.getElementById('deckTitleInput').value.trim()) {
                document.getElementById('deckTitleInput').value = file.name.replace(/\.(docx|txt)$/i, '');
            }
            if (file.name.toLowerCase().endsWith('.docx')) {
                const buf = await file.arrayBuffer();
                const extracted = await extractTextFromDocx(buf);
                document.getElementById('rawTextInput').value = extracted;
                showToast('Đã trích xuất nội dung từ file Word.');
            } else {
                document.getElementById('rawTextInput').value = await file.text();
            }
        } catch (err) {
            showToast(err.message || 'Lỗi đọc file Word.');
        }
    });

    setupDropzone('jsonDropzone', 'jsonFileInput', async (file) => {
        if (!document.getElementById('deckTitleInput').value.trim()) {
            document.getElementById('deckTitleInput').value = file.name.replace(/\.json$/i, '');
        }
        document.getElementById('jsonTextInput').value = await file.text();
        showToast('Đã tải nội dung JSON.');
    });

    document.getElementById('loadSampleWordBtn').addEventListener('click', () => {
        document.getElementById('rawTextInput').value =
            `Câu 1: Máy tính điện tử là gì?
A. Thiết bị lưu trữ thông tin
B. Thiết bị số hóa và biến đổi thông tin
C. Thiết bị lưu trữ và xử lý thông tin
D. Thiết bị tạo và biến đổi thông tin
ANSWER: Thiết bị lưu trữ và xử lý thông tin

Câu 2: Kết quả của phép tính $\\sqrt{144} + 2^3$ bằng bao nhiêu?
A. 18
B. 20
C. 22
D. 24
ANSWER: B`;
    });

    document.getElementById('loadSampleJsonBtn').addEventListener('click', () => {
        document.getElementById('jsonTextInput').value = JSON.stringify([
            {
                question: "Máy tính điện tử là gì?",
                options: [
                    "Thiết bị lưu trữ thông tin",
                    "Thiết bị số hóa và biến đổi thông tin",
                    "Thiết bị lưu trữ và xử lý thông tin",
                    "Thiết bị tạo và biến đổi thông tin"
                ],
                answer: "Thiết bị lưu trữ và xử lý thông tin"
            }
        ], null, 2);
    });

    document.getElementById('parseWordBtn').addEventListener('click', () => {
        const text = document.getElementById('rawTextInput').value;
        const mode = presetSelect.value;
        const res = mode === 'custom-regex'
            ? parseWithCustomRegex(
                text,
                document.getElementById('customRegexInput').value,
                document.getElementById('customFlagsInput').value
            )
            : parseWithPreset(text, mode);

        showImportPreview(res);
    });

    document.getElementById('parseJsonBtn').addEventListener('click', () => {
        try {
            const res = parseJsonDeck(document.getElementById('jsonTextInput').value);
            if (res.suggestedTitle && !document.getElementById('deckTitleInput').value.trim()) {
                document.getElementById('deckTitleInput').value = res.suggestedTitle;
            }
            showImportPreview(res);
        } catch (err) {
            showToast(`Lỗi JSON: ${err.message}`);
        }
    });

    document.getElementById('saveDeckBtn').addEventListener('click', async () => {
        if (!pendingParsedQuestions.length) {
            showToast('Chưa có câu hỏi hợp lệ để lưu.');
            return;
        }
        const title = document.getElementById('deckTitleInput').value.trim() || `Bộ đề ${new Date().toLocaleDateString('vi-VN')}`;
        await saveDeck({ title, source: 'custom', questions: pendingParsedQuestions });

        pendingParsedQuestions = [];
        document.getElementById('deckTitleInput').value = '';
        document.getElementById('rawTextInput').value = '';
        document.getElementById('jsonTextInput').value = '';
        document.getElementById('importPreviewArea').classList.remove('is-open');

        await refreshDecks();
        showToast(`Đã lưu "${title}"!`);
        switchView('decks');
    });
}

function showImportPreview({ questions, warnings }) {
    pendingParsedQuestions = questions;
    const area = document.getElementById('importPreviewArea');
    const summary = document.getElementById('previewSummary');
    const warnEl = document.getElementById('previewWarning');
    const listEl = document.getElementById('previewList');

    area.classList.add('is-open');
    summary.textContent = `Đã nhận diện ${questions.length} câu hỏi hợp lệ`;

    if (warnings && warnings.length) {
        warnEl.textContent = warnings.slice(0, 3).join(' | ');
        warnEl.classList.remove('hidden');
    } else {
        warnEl.classList.add('hidden');
    }

    listEl.innerHTML = '';
    questions.slice(0, 5).forEach((q, idx) => {
        const item = document.createElement('div');
        item.className = 'preview-item';
        item.innerHTML = `<div class="question-label">Xem trước câu ${idx + 1}</div><div class="pq"></div><div class="hint" style="margin-top:6px;">Đáp án đúng: <strong>${escapeHtml(q.answer)}</strong></div>`;
        renderRichContent(item.querySelector('.pq'), q.question);
        listEl.appendChild(item);
    });

    if (questions.length > 5) {
        const more = document.createElement('p');
        more.className = 'hint';
        more.textContent = `... và ${questions.length - 5} câu hỏi nữa.`;
        listEl.appendChild(more);
    }
}

function setupDropzone(zoneId, inputId, onFile) {
    const zone = document.getElementById(zoneId);
    const input = document.getElementById(inputId);

    zone.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
        if (input.files[0]) onFile(input.files[0]);
        input.value = '';
    });

    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
    });
}

// ---------- Backup & Restore Modal ----------
function setupBackupModal() {
    document.getElementById('backupBtn').addEventListener('click', () => {
        openModal(`
      <h3>Sao lưu & Đồng bộ Offline</h3>
      <p class="subtitle">Chuyển toàn bộ bộ đề và lịch sử điểm số giữa máy tính Windows và điện thoại.</p>
      <div style="display:flex; flex-direction:column; gap:10px;">
        <button class="btn btn-primary" id="exportBackupBtn" type="button">Tải xuống file sao lưu (.json)</button>
        <label class="btn btn-secondary" style="cursor:pointer;">
          Khôi phục từ file sao lưu
          <input type="file" id="importBackupInput" accept=".json" hidden />
        </label>
        <button class="btn btn-ghost" id="restoreDefaultsBtn" type="button">Khôi phục các bộ đề mặc định (questJSON)</button>
        <button class="btn btn-ghost" id="forceRefreshCacheBtn" type="button">Làm mới giao diện (Xóa cache cũ)</button>
      </div>
      <div style="display:flex; justify-content:flex-end;">
        <button class="btn btn-ghost btn-sm" id="closeModalBtn" type="button">Đóng</button>
      </div>
    `);

        document.getElementById('closeModalBtn').onclick = closeModal;

        document.getElementById('exportBackupBtn').onclick = async () => {
            const json = await exportAllBackup();
            downloadFile(`study-bloom-backup-${new Date().toISOString().slice(0, 10)}.json`, json);
            showToast('Đã xuất file sao lưu.');
        };

        document.getElementById('importBackupInput').onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
                const count = await importBackup(await file.text());
                await refreshDecks();
                closeModal();
                showToast(`Đã khôi phục ${count} bộ đề!`);
            } catch (err) {
                showToast(err.message);
            }
        };

        document.getElementById('restoreDefaultsBtn').onclick = async () => {
            const added = await syncDefaultDecks(true);
            await refreshDecks();
            closeModal();
            showToast(added ? `Đã khôi phục ${added} bộ đề mặc định.` : 'Các bộ đề mặc định đều đã có sẵn.');
        };

        document.getElementById('forceRefreshCacheBtn').onclick = async () => {
            try {
                if ('caches' in window) {
                    const keys = await caches.keys();
                    await Promise.all(keys.map((k) => caches.delete(k)));
                }
                if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map((r) => r.update()));
                }
            } catch (_) { }
            window.location.reload();
        };
    });
}

// ---------- Smooth Modal & Toast Helpers ----------
function openModal(html) {
    const backdrop = document.getElementById('modalBackdrop');
    const content = document.getElementById('modalContent');
    content.innerHTML = html;
    backdrop.setAttribute('aria-hidden', 'false');
    void backdrop.offsetWidth;
    backdrop.classList.add('open');
    backdrop.onclick = (e) => { if (e.target === backdrop) closeModal(); };
}

function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
}

function showToast(msg) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    container.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 320);
    }, 2900);
}

function downloadFile(filename, content) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function slugify(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'deck';
}

function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}