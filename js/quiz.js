import { saveDeck } from './db.js';
import { renderRichContent } from './renderer.js';

function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function formatTime(totalSec) {
    const m = Math.floor(totalSec / 60).toString().padStart(2, '0');
    const s = (totalSec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

export class QuizController {
    constructor(container, { onExit, onToast }) {
        this.container = container;
        this.onExit = onExit;
        this.onToast = onToast;
        this.timerId = null;
        this.session = null;
        this.boundKeyHandler = this.handleKeydown.bind(this);
    }

    start({ deck, mode, retryOnly = false, timeLimitMinutes = 0 }) {
        this.cleanup();

        let sourceQuestions = deck.questions;
        if (retryOnly) {
            const wrongSet = new Set(deck.stats?.wrongIds || []);
            sourceQuestions = deck.questions.filter((q) => wrongSet.has(q.id));
            if (!sourceQuestions.length) {
                this.onToast('Không có câu sai nào để ôn lại!');
                this.onExit();
                return;
            }
        }

        // Xáo trộn cả thứ tự câu hỏi lẫn thứ tự 4 đáp án
        const prepared = shuffleArray(sourceQuestions).map((q) => ({
            ...q,
            shuffledOptions: shuffleArray(q.options)
        }));

        this.session = {
            deck,
            mode, // 'practice' | 'exam'
            retryOnly,
            questions: prepared,
            index: 0,
            answers: {}, // { [questionId]: selectedOptionString }
            locked: {},  // Dùng cho practice mode
            secondsLeft: mode === 'exam' && timeLimitMinutes > 0 ? timeLimitMinutes * 60 : null,
            finished: false
        };

        document.addEventListener('keydown', this.boundKeyHandler);
        if (this.session.secondsLeft !== null) {
            this.timerId = setInterval(() => {
                if (!this.session || this.session.finished) return;
                this.session.secondsLeft--;
                const timerEl = this.container.querySelector('#examTimer');
                if (timerEl) timerEl.textContent = formatTime(Math.max(0, this.session.secondsLeft));
                if (this.session.secondsLeft <= 0) {
                    this.onToast('Hết giờ! Hệ thống tự động nộp bài.');
                    this.finishExam();
                }
            }, 1000);
        }

        this.render();
    }

    cleanup() {
        if (this.timerId) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
        document.removeEventListener('keydown', this.boundKeyHandler);
    }

    handleKeydown(e) {
        if (!this.session || this.session.finished) return;
        if (['1', '2', '3', '4'].includes(e.key)) {
            const idx = Number(e.key) - 1;
            const q = this.session.questions[this.session.index];
            if (q && q.shuffledOptions[idx]) {
                this.selectOption(q.shuffledOptions[idx]);
            }
        } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
            const q = this.session.questions[this.session.index];
            if (this.session.mode === 'practice' && !this.session.locked[q.id]) return;
            if (this.session.index < this.session.questions.length - 1) {
                this.session.index++;
                this.render();
            } else if (this.session.mode === 'practice' && this.session.locked[q.id]) {
                this.finishPractice();
            }
        }
    }

    selectOption(optionText) {
        const s = this.session;
        const q = s.questions[s.index];
        if (s.mode === 'practice') {
            if (s.locked[q.id]) return;
            s.answers[q.id] = optionText;
            s.locked[q.id] = true;
            this.render();
        } else {
            s.answers[q.id] = optionText;
            this.render();
        }
    }

    async persistCompletionStats() {
        const s = this.session;
        const deck = s.deck;
        const wrongInRun = [];
        const correctInRun = [];

        s.questions.forEach((q) => {
            if (s.answers[q.id] === q.answer) correctInRun.push(q.id);
            else wrongInRun.push(q.id);
        });

        const total = s.questions.length;
        const correct = correctInRun.length;
        const score = Number(((correct / total) * 10).toFixed(2));

        const stats = deck.stats || { completedCount: 0, wrongIds: [], scoreHistory: [] };

        if (s.retryOnly) {
            // Làm lại câu sai: gỡ các câu đã làm đúng, KHÔNG cộng completedCount & KHÔNG vẽ lên đồ thị toàn đề
            const stillWrong = new Set(stats.wrongIds || []);
            correctInRun.forEach((id) => stillWrong.delete(id));
            wrongInRun.forEach((id) => stillWrong.add(id));
            stats.wrongIds = Array.from(stillWrong);
        } else {
            // Hoàn thành 100% toàn bộ bộ đề -> +1 lần hoàn thành & lưu lịch sử điểm
            stats.completedCount = (stats.completedCount || 0) + 1;
            stats.wrongIds = wrongInRun;
            stats.scoreHistory = [
                ...(stats.scoreHistory || []),
                {
                    date: Date.now(),
                    score,
                    correct,
                    total,
                    mode: s.mode
                }
            ].slice(-50); // Giữ tối đa 50 điểm gần nhất để bộ nhớ siêu nhẹ
        }

        deck.stats = stats;
        await saveDeck(deck);
        return { correct, total, score, wrongQuestions: s.questions.filter((q) => s.answers[q.id] !== q.answer) };
    }

    async finishPractice() {
        this.cleanup();
        this.session.finished = true;
        const summary = await this.persistCompletionStats();
        this.renderResult(summary);
    }

    async finishExam() {
        this.cleanup();
        this.session.finished = true;
        const summary = await this.persistCompletionStats();
        this.renderResult(summary);
    }

    render() {
        const s = this.session;
        const q = s.questions[s.index];
        const total = s.questions.length;
        const userAns = s.answers[q.id];
        const isLocked = Boolean(s.locked[q.id]);
        const progressPct = Math.round(((s.index + 1) / total) * 100);
        const modeLabel = s.retryOnly
            ? 'Ôn câu hay sai'
            : s.mode === 'practice'
                ? 'Ôn tập'
                : 'Thi thử';

        this.container.innerHTML = `
      <div class="quiz-topbar">
        <button class="btn btn-ghost btn-sm" id="quitQuizBtn">← Thoát</button>
        <div style="text-align:center;">
          <div style="font-weight:600; font-size:0.95rem;">${escapeBasic(s.deck.title)}</div>
          <div class="hint">${modeLabel} • Câu ${s.index + 1} / ${total}</div>
        </div>
        <div>
          ${s.secondsLeft !== null ? `<span id="examTimer" class="deck-badge">${formatTime(s.secondsLeft)}</span>` : `<span class="deck-badge">${progressPct}%</span>`}
        </div>
      </div>

      <div class="quiz-progress-wrap">
        <div class="quiz-progress-bar" style="width: ${progressPct}%"></div>
      </div>

      <div class="quiz-card">
        <div class="question-label">Câu ${s.index + 1}</div>
        <div id="questionBody" class="question-body"></div>
        <div id="optionsList" class="options-list"></div>
        <div id="feedbackSlot"></div>

        <div class="quiz-nav-footer">
          ${s.mode === 'exam' ? `
            <button class="btn btn-ghost" id="prevQBtn" ${s.index === 0 ? 'disabled' : ''}>← Câu trước</button>
            <div style="display:flex; gap:8px;">
              ${s.index < total - 1
                    ? `<button class="btn btn-secondary" id="nextQBtn">Câu sau →</button>`
                    : ''}
              <button class="btn btn-primary" id="submitExamBtn">Nộp bài (${Object.keys(s.answers).length}/${total})</button>
            </div>
          ` : `
            <span class="hint">Phím tắt: 1-4 chọn, Enter sang câu tiếp</span>
            ${isLocked ? `
              <button class="btn btn-primary" id="nextPracticeBtn">
                ${s.index < total - 1 ? 'Câu tiếp theo →' : 'Hoàn thành lượt ôn'}
              </button>
            ` : ''}
          `}
        </div>
      </div>

      ${s.mode === 'exam' ? `
        <div class="exam-palette">
          <div class="hint">Danh sách câu hỏi (${Object.keys(s.answers).length}/${total} đã chọn)</div>
          <div class="palette-grid" id="paletteGrid"></div>
        </div>
      ` : ''}
    `;

        renderRichContent(this.container.querySelector('#questionBody'), q.question);

        const optionsList = this.container.querySelector('#optionsList');
        const keys = ['A', 'B', 'C', 'D'];
        q.shuffledOptions.forEach((opt, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'option-btn';
            if (s.mode === 'practice' && isLocked) {
                btn.disabled = true;
                if (opt === q.answer) btn.classList.add('correct');
                else if (opt === userAns) btn.classList.add('wrong');
            } else if (s.mode === 'exam' && opt === userAns) {
                btn.classList.add('selected');
            }

            btn.innerHTML = `<span class="option-key">${keys[i]}</span><div class="option-content"></div>`;
            renderRichContent(btn.querySelector('.option-content'), opt);
            btn.addEventListener('click', () => this.selectOption(opt));
            optionsList.appendChild(btn);
        });

        if (s.mode === 'practice' && isLocked) {
            const isRight = userAns === q.answer;
            const fb = this.container.querySelector('#feedbackSlot');
            fb.innerHTML = `
        <div class="quiz-feedback ${isRight ? 'is-correct' : 'is-wrong'}">
          <span>${isRight ? '✓ Chính xác!' : '✕ Chưa đúng — Đáp án đúng đã được tô xanh để bạn đối chiếu.'}</span>
        </div>
      `;
        }

        if (s.mode === 'exam') {
            const palette = this.container.querySelector('#paletteGrid');
            s.questions.forEach((item, idx) => {
                const dot = document.createElement('button');
                dot.type = 'button';
                dot.className = 'palette-dot';
                if (s.answers[item.id]) dot.classList.add('answered');
                if (idx === s.index) dot.classList.add('current');
                dot.textContent = idx + 1;
                dot.addEventListener('click', () => {
                    s.index = idx;
                    this.render();
                });
                palette.appendChild(dot);
            });
        }

        this.container.querySelector('#quitQuizBtn').addEventListener('click', () => {
            this.cleanup();
            this.onExit();
        });

        const nextPractice = this.container.querySelector('#nextPracticeBtn');
        if (nextPractice) {
            nextPractice.addEventListener('click', () => {
                if (s.index < total - 1) {
                    s.index++;
                    this.render();
                } else {
                    this.finishPractice();
                }
            });
        }

        const prevBtn = this.container.querySelector('#prevQBtn');
        if (prevBtn) prevBtn.addEventListener('click', () => { s.index--; this.render(); });

        const nextQBtn = this.container.querySelector('#nextQBtn');
        if (nextQBtn) nextQBtn.addEventListener('click', () => { s.index++; this.render(); });

        const submitExamBtn = this.container.querySelector('#submitExamBtn');
        if (submitExamBtn) submitExamBtn.addEventListener('click', () => this.finishExam());
    }

    renderResult({ correct, total, score, wrongQuestions }) {
        const s = this.session;
        this.container.innerHTML = `
      <div class="card result-hero">
        <span class="deck-badge">${s.retryOnly ? 'Hoàn thành ôn câu sai' : 'Đã ghi nhận +1 lần hoàn thành'}</span>
        <div class="result-score">${score} / 10</div>
        <p>Đúng <strong>${correct}</strong> trên <strong>${total}</strong> câu (${Math.round((correct / total) * 100)}%)</p>
        <div style="display:flex; justify-content:center; gap:10px; margin-top:20px; flex-wrap:wrap;">
          <button class="btn btn-secondary" id="backDecksBtn">Về danh sách bộ đề</button>
          <button class="btn btn-primary" id="retrySameModeBtn">Làm lại từ đầu</button>
          ${wrongQuestions.length > 0 ? `<button class="btn btn-ghost" id="retryWrongNowBtn">Ôn ngay ${wrongQuestions.length} câu sai</button>` : ''}
        </div>
      </div>

      <div style="margin-top:24px;">
        <h3>${wrongQuestions.length ? `Các câu làm sai (${wrongQuestions.length} câu)` : 'Xuất sắc! Bạn không sai câu nào.'}</h3>
        <div id="wrongReviewList" class="wrong-review-list"></div>
      </div>
    `;

        const reviewList = this.container.querySelector('#wrongReviewList');
        wrongQuestions.forEach((q, idx) => {
            const card = document.createElement('div');
            card.className = 'wrong-review-card';
            const userPick = s.answers[q.id] || '(Chưa chọn)';
            card.innerHTML = `
        <div class="question-label">Câu sai #${idx + 1}</div>
        <div class="review-q"></div>
        <div class="review-answer-row review-user-ans"><strong>Bạn chọn:</strong> <span class="u-ans"></span></div>
        <div class="review-answer-row review-correct-ans"><strong>Đáp án đúng:</strong> <span class="c-ans"></span></div>
      `;
            renderRichContent(card.querySelector('.review-q'), q.question);
            renderRichContent(card.querySelector('.u-ans'), userPick);
            renderRichContent(card.querySelector('.c-ans'), q.answer);
            reviewList.appendChild(card);
        });

        this.container.querySelector('#backDecksBtn').addEventListener('click', () => this.onExit());
        this.container.querySelector('#retrySameModeBtn').addEventListener('click', () => {
            this.start({ deck: s.deck, mode: s.mode, retryOnly: s.retryOnly });
        });
        const retryWrongBtn = this.container.querySelector('#retryWrongNowBtn');
        if (retryWrongBtn) {
            retryWrongBtn.addEventListener('click', () => {
                this.start({ deck: s.deck, mode: 'practice', retryOnly: true });
            });
        }
    }
}

function escapeBasic(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}