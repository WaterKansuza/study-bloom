import { normalizeQuestionsArray } from './db.js';

/**
 * Chuyển đổi HTML từ Mammoth (file .docx) thành văn bản sạch,
 * giữ nguyên các bảng trong Word thành bảng Markdown.
 */
export async function extractTextFromDocx(arrayBuffer) {
    if (!window.mammoth) {
        throw new Error('Thư viện đọc file Word chưa tải xong. Hãy kiểm tra kết nối mạng ở lần đầu mở web.');
    }
    const result = await window.mammoth.convertToHtml({ arrayBuffer });
    const parser = new DOMParser();
    const doc = parser.parseFromString(result.value, 'text/html');

    function nodeToText(node) {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (node.nodeType !== Node.ELEMENT_NODE) return '';

        const tag = node.tagName.toLowerCase();

        if (tag === 'table') {
            const rows = Array.from(node.querySelectorAll('tr'));
            if (!rows.length) return '';
            const mdRows = rows.map((tr) => {
                const cells = Array.from(tr.querySelectorAll('th, td')).map((td) =>
                    td.textContent.replace(/\s+/g, ' ').trim()
                );
                return `| ${cells.join(' | ')} |`;
            });
            const colCount = rows[0].querySelectorAll('th, td').length || 1;
            const sep = `| ${Array(colCount).fill(':---').join(' | ')} |`;
            mdRows.splice(1, 0, sep);
            return `\n${mdRows.join('\n')}\n`;
        }

        if (tag === 'br') return '\n';

        const inner = Array.from(node.childNodes).map(nodeToText).join('');
        if (['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4'].includes(tag)) {
            return `${inner.trim()}\n`;
        }
        return inner;
    }

    return Array.from(doc.body.childNodes)
        .map(nodeToText)
        .join('')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/**
 * Chuẩn hóa đáp án: hỗ trợ cả "ANSWER: C" lẫn "ANSWER: Nội dung đầy đủ"
 */
function resolveAnswer(rawAns, options) {
    const cleaned = rawAns.trim();
    const letterMatch = cleaned.match(/^([A-Da-d])(?:[.)\s]|$)/);
    if (letterMatch && cleaned.length <= 3) {
        const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (options[idx]) return options[idx];
    }
    const exact = options.find((o) => o.toLowerCase() === cleaned.toLowerCase());
    if (exact) return exact;

    // Thử bỏ tiền tố "A. " nếu người dùng copy cả chữ cái
    const stripped = cleaned.replace(/^[A-Da-d][.)]\s*/, '').trim();
    const partial = options.find((o) => o.toLowerCase() === stripped.toLowerCase());
    return partial || cleaned;
}

/**
 * Tách câu hỏi theo Preset (chạy O(N), không bị treo với 400+ câu có bảng)
 */
export function parseWithPreset(rawText, presetKey) {
    const text = rawText.replace(/\r\n/g, '\n').trim();
    if (!text) return { questions: [], warnings: ['Chưa có nội dung văn bản.'] };

    const config = {
        'standard': {
            qStart: /^(?:Câu|Question)\s+\d+\s*[:.)]\s*/i,
            ansPrefix: /^ANSWER\s*:\s*/i,
            optDelim: /[.)]/
        },
        'vn-dapan': {
            qStart: /^Câu\s+\d+\s*[:.)]\s*/i,
            ansPrefix: /^(?:Đáp án|Dap an|ANSWER)\s*:\s*/i,
            optDelim: /[.)]/
        },
        'en-question': {
            qStart: /^(?:Question|Q)\s*\d+\s*[:.)]\s*/i,
            ansPrefix: /^(?:Answer|Ans)\s*:\s*/i,
            optDelim: /[.)]/
        }
    }[presetKey] || {
        qStart: /^(?:Câu|Question)\s+\d+\s*[:.)]\s*/i,
        ansPrefix: /^(?:ANSWER|Đáp án|Answer)\s*:\s*/i,
        optDelim: /[.)]/
    };

    const lines = text.split('\n');
    const blocks = [];
    let current = [];

    for (const line of lines) {
        if (config.qStart.test(line.trim())) {
            if (current.length) blocks.push(current);
            current = [line.trim().replace(config.qStart, '')];
        } else if (current.length) {
            current.push(line);
        }
    }
    if (current.length) blocks.push(current);

    const parsed = [];
    const warnings = [];

    blocks.forEach((blockLines, idx) => {
        const qLines = [];
        const opts = { A: [], B: [], C: [], D: [] };
        let ansLine = '';
        let state = 'Q';

        for (const line of blockLines) {
            const t = line.trim();
            if (config.ansPrefix.test(t)) {
                ansLine = t.replace(config.ansPrefix, '').trim();
                state = 'ANS';
                continue;
            }
            const optMatch = t.match(/^([A-D])[.)]\s*(.*)$/);
            if (optMatch && state !== 'ANS') {
                state = optMatch[1];
                opts[state].push(optMatch[2]);
                continue;
            }
            if (state === 'Q') qLines.push(line);
            else if (['A', 'B', 'C', 'D'].includes(state) && t !== '') opts[state].push(t);
        }

        const question = qLines.join('\n').trim();
        const options = ['A', 'B', 'C', 'D'].map((k) => opts[k].join(' ').trim());

        if (!question || options.some((o) => !o) || !ansLine) {
            warnings.push(`Câu thứ ${idx + 1} thiếu dữ liệu (kiểm tra lại A/B/C/D hoặc dòng đáp án).`);
            return;
        }

        const answer = resolveAnswer(ansLine, options);
        if (!options.includes(answer)) {
            warnings.push(`Câu "${question.slice(0, 35)}..." có đáp án "${ansLine}" không khớp 4 lựa chọn.`);
            return;
        }

        parsed.push({ question, options, answer });
    });

    return {
        questions: normalizeQuestionsArray(parsed),
        warnings
    };
}

/**
 * Tách câu hỏi bằng Regex tùy chỉnh (do người dùng hoặc AI cung cấp)
 */
export function parseWithCustomRegex(rawText, pattern, flags = 'gms') {
    if (!pattern.trim()) {
        return { questions: [], warnings: ['Vui lòng nhập biểu thức Regex.'] };
    }
    const normalizedFlags = flags.includes('g') ? flags : `${flags}g`;
    let regex;
    try {
        regex = new RegExp(pattern, normalizedFlags);
    } catch (err) {
        return { questions: [], warnings: [`Regex không hợp lệ: ${err.message}`] };
    }

    const parsed = [];
    const warnings = [];
    let match;
    let guard = 0;

    while ((match = regex.exec(rawText)) !== null && guard < 5000) {
        guard++;
        if (match.index === regex.lastIndex) regex.lastIndex++;

        const g = match.groups || {};
        const question = (g.question ?? match[1] ?? '').trim();
        const optA = (g.optA ?? g.a ?? match[2] ?? '').trim();
        const optB = (g.optB ?? g.b ?? match[3] ?? '').trim();
        const optC = (g.optC ?? g.c ?? match[4] ?? '').trim();
        const optD = (g.optD ?? g.d ?? match[5] ?? '').trim();
        const rawAns = (g.answer ?? g.ans ?? match[6] ?? '').trim();

        const options = [optA, optB, optC, optD];
        if (!question || options.some((o) => !o) || !rawAns) {
            warnings.push(`Khớp #${guard} bị thiếu trường dữ liệu.`);
            continue;
        }

        const answer = resolveAnswer(rawAns, options);
        if (!options.includes(answer)) {
            warnings.push(`Câu "${question.slice(0, 35)}..." có đáp án "${rawAns}" không khớp A/B/C/D.`);
            continue;
        }
        parsed.push({ question, options, answer });
    }

    return {
        questions: normalizeQuestionsArray(parsed),
        warnings
    };
}

/**
 * Tạo Prompt tối ưu để hỏi AI sinh ra 1 Regex duy nhất từ 1-2 câu mẫu
 */
export function buildAiRegexPrompt(rawText) {
    const sample = (rawText || '').trim().slice(0, 1500) ||
        `Câu 1: Ví dụ câu hỏi?
A. Đáp án 1
B. Đáp án 2
C. Đáp án 3
D. Đáp án 4
ANSWER: Đáp án 3`;

    return `Tôi có một file đề trắc nghiệm hơn 400 câu theo đúng cấu trúc như đoạn mẫu dưới đây.
Hãy viết cho tôi DUY NHẤT 1 biểu thức JavaScript RegExp (tương thích flags "gms") để tách toàn bộ các câu hỏi mà không bị backtracking nặng.

Yêu cầu bắt buộc:
- Dùng đúng 6 named capture groups: (?<question>...), (?<optA>...), (?<optB>...), (?<optC>...), (?<optD>...), (?<answer>...)
- Phần question có thể có nhiều dòng hoặc bảng Markdown.
- Chỉ trả về chuỗi pattern (không bọc dấu /.../ ở hai đầu) để tôi dán thẳng vào new RegExp(pattern, "gms").

Đoạn mẫu từ file của tôi:
"""
${sample}
"""`;
}

export function parseJsonDeck(jsonText) {
    const data = JSON.parse(jsonText);
    const rawList = Array.isArray(data) ? data : data.questions;
    if (!Array.isArray(rawList)) {
        throw new Error('JSON phải là mảng câu hỏi [...] hoặc object có trường "questions".');
    }
    const valid = normalizeQuestionsArray(rawList);
    const warnings = [];
    if (valid.length < rawList.length) {
        warnings.push(`Đã bỏ qua ${rawList.length - valid.length} câu không đủ 4 options hoặc thiếu đáp án.`);
    }
    return {
        suggestedTitle: !Array.isArray(data) && data.title ? data.title : '',
        questions: valid,
        warnings
    };
}