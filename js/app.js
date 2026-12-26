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
const PRIMARY_VIEW_NAMES = ['decks', 'import', 'dashboard'];
let activePrimaryViewIndex = 0;
let swipeStart = null;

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
    setupPrimaryViewTrack();
    setupNavigation();
    setupSwipeNavigation();
    setupImportHandlers();
    setupBackupModal();

    await syncDefaultDecks(false);
    await refreshDecks();
});

function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch(() => { });
    }
}

function setupOfflineIndicator() {
    const badge = document.getElementById('offlineBadge');
    const update = () => badge.classList.toggle('hidden', navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
}

function setupThemeToggle() {
    const btn = document.getElementById('themeToggle');
    btn.addEventListener('click', () => {
        const root = document.documentElement;
        const current = root.getAttribute('data-theme') || 'dark';
        const next = current === 'dark' ? 'light' : 'dark';
        const applyTheme = () => {
            root.setAttribute('data-theme', next);
            localStorage.setItem('sb_theme', next);
            document.getElementById('metaThemeColor')?.setAttribute('content', next === 'dark' ? '#1F1E1B' : '#F5F4EF');
        };

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
            typeof document.startViewTransition !== 'function') {
            applyTheme();
            return;
        }

        const rect = btn.getBoundingClientRect();
        const originX = rect.left + rect.width / 2;
        const originY = rect.top + rect.height / 2;
        const radius = Math.ceil(Math.max(
            Math.hypot(originX, originY),
            Math.hypot(window.innerWidth - originX, originY),
            Math.hypot(originX, window.innerHeight - originY),
            Math.hypot(window.innerWidth - originX, window.innerHeight - originY)
        ));

        root.style.setProperty('--theme-origin-x', `${originX}px`);
        root.style.setProperty('--theme-origin-y', `${originY}px`);
        root.style.setProperty('--theme-reveal-radius', `${radius}px`);
        root.setAttribute('data-theme-transition', next === 'dark' ? 'to-dark' : 'to-light');

        const transition = document.startViewTransition(applyTheme);
        const clearTransitionState = () => {
            root.removeAttribute('data-theme-transition');
            root.style.removeProperty('--theme-origin-x');
            root.style.removeProperty('--theme-origin-y');
            root.style.removeProperty('--theme-reveal-radius');
        };
        transition.finished.then(clearTransitionState, clearTransitionState);
    });
}

function setupNavigation() {
    document.querySelectorAll('.nav-pill[data-view]').forEach((btn) => {
        btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.getElementById('brandHome').addEventListener('click', (e) => {
        e.preventDefault();
        quiz.cleanup();
        switchView('decks');
    });
    document.getElementById('goImportBtn').addEventListener('click', () => switchView('import'));
}

function setupPrimaryViewTrack() {
    const views = document.querySelectorAll('.primary-view');
    if ('ResizeObserver' in window) {
        const observer = new ResizeObserver(updateActiveViewHeight);
        views.forEach((view) => observer.observe(view));
    } else {
        window.addEventListener('resize', updateActiveViewHeight);
    }

    syncPrimaryViewTrack();
}

function syncPrimaryViewTrack() {
    const track = document.getElementById('primaryViewsTrack');
    track.style.setProperty('--track-offset', `${-activePrimaryViewIndex * 100 / PRIMARY_VIEW_NAMES.length}%`);
    requestAnimationFrame(updateActiveViewHeight);
}

function updateActiveViewHeight() {
    const viewport = document.getElementById('primaryViewsViewport');
    if (viewport.classList.contains('hidden')) return;

    const activeView = document.getElementById(`view-${PRIMARY_VIEW_NAMES[activePrimaryViewIndex]}`);
    viewport.style.height = `${Math.ceil(activeView.getBoundingClientRect().height)}px`;
}

function setupSwipeNavigation() {
    const viewport = document.getElementById('primaryViewsViewport');
    viewport.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch' || !event.isPrimary || isSwipeExcluded(event.target)) return;
        swipeStart = {
            x: event.clientX,
            y: event.clientY,
            pointerId: event.pointerId,
            viewIndex: activePrimaryViewIndex
        };
    }, { passive: true });

    window.addEventListener('pointerup', (event) => {
        const start = swipeStart;
        swipeStart = null;
        if (!start || event.pointerId !== start.pointerId || isSwipeExcluded(event.target)) return;

        const selection = window.getSelection();
        if (selection && !selection.isCollapsed) return;

        const deltaX = event.clientX - start.x;
        const deltaY = event.clientY - start.y;
        if (Math.abs(deltaX) < 56 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;

        const nextIndex = start.viewIndex + (deltaX < 0 ? 1 : -1);
        if (nextIndex >= 0 && nextIndex < PRIMARY_VIEW_NAMES.length) {
            switchView(PRIMARY_VIEW_NAMES[nextIndex]);
        }
    }, { passive: true });

    window.addEventListener('pointercancel', () => { swipeStart = null; }, { passive: true });
}

function isSwipeExcluded(target) {
    return target instanceof Element && Boolean(target.closest(
        'button, a, input, textarea, select, label, [contenteditable="true"], ' +
        '.upload-dropzone, .table-scroll, .stats-table-wrap, .preview-list, [data-no-swipe]'
    ));
}

function switchView(viewName) {
    const isQuiz = viewName === 'quiz';
    const nextIndex = PRIMARY_VIEW_NAMES.indexOf(viewName);
    if (!isQuiz && nextIndex === -1) return;
    if (!isQuiz) quiz.cleanup();

    if (!isQuiz) activePrimaryViewIndex = nextIndex;
    document.getElementById('primaryViewsViewport').classList.toggle('hidden', isQuiz);
    document.getElementById('view-quiz').classList.toggle('active', isQuiz);
    document.getElementById('view-quiz').inert = !isQuiz;
    document.getElementById('view-quiz').setAttribute('aria-hidden', String(!isQuiz));

    document.querySelectorAll('.primary-view').forEach((view, index) => {
        const isActive = !isQuiz && index === activePrimaryViewIndex;
        view.classList.toggle('active', isActive);
        view.inert = !isActive;
        view.setAttribute('aria-hidden', String(!isActive));
    });

    document.querySelectorAll('.nav-pill[data-view]').forEach((button) => {
        const isActive = !isQuiz && button.dataset.view === viewName;
        button.classList.toggle('active', isActive);
        if (isActive) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    });

    syncPrimaryViewTrack();
    if (viewName === 'dashboard') {
        renderDashboard(decksCache);
        requestAnimationFrame(updateActiveViewHeight);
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
          <button class="btn btn-primary btn-sm practice-btn">Ôn tập</button>
          <button class="btn btn-secondary btn-sm exam-btn">Thi thử</button>
        </div>
        ${wrongCount > 0 ? `<button class="btn btn-ghost btn-sm retry-wrong-btn">Làm lại ${wrongCount} câu sai</button>` : ''}
        <div class="deck-footer-tools">
          <button class="link-btn export-json-btn">Xuất JSON</button>
          <button class="btn btn-danger-ghost btn-sm delete-deck-btn">Xóa bộ đề</button>
        </div>
      </div>
    `;

        card.querySelector('.practice-btn').addEventListener('click', () => {
            switchView('quiz');
            quiz.start({ deck, mode: 'practice' });
        });

        card.querySelector('.exam-btn').addEventListener('click', (event) => openExamModal(deck, event.currentTarget));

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

function openExamModal(deck, trigger) {
    const suggestedMins = Math.max(5, Math.ceil(deck.questions.length * 0.75));
    openModal(`
    <h3>Cài đặt Thi thử</h3>
    <p class="subtitle">${escapeHtml(deck.title)} (${deck.questions.length} câu)</p>
    <div class="form-group">
      <label for="examMinutesInput">Thời gian làm bài (phút, nhập 0 nếu không giới hạn)</label>
      <input type="number" id="examMinutesInput" class="input" min="0" max="240" value="${suggestedMins}" />
    </div>
    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button class="btn btn-ghost" id="closeModalBtn">Hủy</button>
      <button class="btn btn-primary" id="startExamNowBtn">Bắt đầu thi</button>
    </div>
  `, trigger);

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
    // Segmented tabs
    document.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
            document.querySelectorAll('.import-panel').forEach((p) => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`import-tab-${btn.dataset.importTab}`).classList.add('active');
        });
    });

    // Preset toggle advanced regex
    const presetSelect = document.getElementById('presetSelect');
    const advBox = document.getElementById('advancedRegexBox');
    presetSelect.addEventListener('change', () => {
        advBox.classList.toggle('hidden', presetSelect.value !== 'custom-regex');
    });

    // Copy AI Regex Prompt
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

    // Word dropzone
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

    // JSON dropzone
    setupDropzone('jsonDropzone', 'jsonFileInput', async (file) => {
        if (!document.getElementById('deckTitleInput').value.trim()) {
            document.getElementById('deckTitleInput').value = file.name.replace(/\.json$/i, '');
        }
        document.getElementById('jsonTextInput').value = await file.text();
        showToast('Đã tải nội dung JSON.');
    });

    // Sample buttons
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

    // Parse Word / Regex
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

    // Parse JSON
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

    // Save deck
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
        document.getElementById('importPreviewArea').classList.add('hidden');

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

    area.classList.remove('hidden');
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
    document.getElementById('backupBtn').addEventListener('click', (event) => {
        openModal(`
      <h3>Sao lưu & Đồng bộ Offline</h3>
      <p class="subtitle">Chuyển toàn bộ bộ đề và lịch sử điểm số giữa máy tính Windows và điện thoại.</p>
      <div style="display:flex; flex-direction:column; gap:10px;">
        <button class="btn btn-primary" id="exportBackupBtn">Tải xuống file sao lưu (.json)</button>
        <label class="btn btn-secondary" style="cursor:pointer;">
          Khôi phục từ file sao lưu
          <input type="file" id="importBackupInput" accept=".json" hidden />
        </label>
        <button class="btn btn-ghost" id="restoreDefaultsBtn">Khôi phục các bộ đề mặc định (questJSON)</button>
      </div>
      <div style="display:flex; justify-content:flex-end;">
        <button class="btn btn-ghost btn-sm" id="closeModalBtn">Đóng</button>
      </div>
    `, event.currentTarget);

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
    });
}

// ---------- Helpers ----------
function openModal(html, trigger = document.activeElement) {
    const backdrop = document.getElementById('modalBackdrop');
    const content = document.getElementById('modalContent');
    content.innerHTML = html;
    backdrop.classList.remove('hidden');
    if (trigger instanceof HTMLElement) {
        const triggerRect = trigger.getBoundingClientRect();
        const modalRect = content.getBoundingClientRect();
        content.style.setProperty('--modal-origin-x', `${triggerRect.left + triggerRect.width / 2 - modalRect.left}px`);
        content.style.setProperty('--modal-origin-y', `${triggerRect.top + triggerRect.height / 2 - modalRect.top}px`);
    }
    backdrop.onclick = (e) => { if (e.target === backdrop) closeModal(); };
}

function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
}

function showToast(msg) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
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