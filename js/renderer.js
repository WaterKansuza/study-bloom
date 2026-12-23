function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatInline(text, mathTokens) {
    let escaped = escapeHtml(text);
    // Inline code
    escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic
    escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    // Khôi phục biểu thức toán đã bảo vệ
    escaped = escaped.replace(/@@MATH_(\d+)@@/g, (_, idx) => escapeHtml(mathTokens[Number(idx)] || ''));
    return escaped;
}

function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line) {
    return /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*(:?-{2,}:?)?\s*\|?\s*$/.test(line);
}

/**
 * Chuyển đổi text có bảng Markdown, xuống dòng & toán học thành HTML an toàn
 */
export function markdownToSafeHtml(rawText) {
    if (!rawText) return '';

    // Bước 1: Bảo vệ công thức $$...$$ và $...$ khỏi Markdown parser
    const mathTokens = [];
    const protectedText = String(rawText)
        .replace(/\$\$([\s\S]+?)\$\$/g, (m) => {
            mathTokens.push(m);
            return `@@MATH_${mathTokens.length - 1}@@`;
        })
        .replace(/\$([^\n$]+?)\$/g, (m) => {
            mathTokens.push(m);
            return `@@MATH_${mathTokens.length - 1}@@`;
        });

    const lines = protectedText.replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];

        // Code block ```
        if (line.trim().startsWith('```')) {
            const codeLines = [];
            i++;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(escapeHtml(lines[i]));
                i++;
            }
            i++;
            html.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
            continue;
        }

        // Markdown Table
        if (
            line.includes('|') &&
            i + 1 < lines.length &&
            isTableSeparator(lines[i + 1])
        ) {
            const headers = splitTableRow(line);
            const alignments = splitTableRow(lines[i + 1]).map((sep) => {
                if (sep.startsWith(':') && sep.endsWith(':')) return 'center';
                if (sep.endsWith(':')) return 'right';
                return 'left';
            });
            i += 2;

            const bodyRows = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
                bodyRows.push(splitTableRow(lines[i]));
                i++;
            }

            let tableHtml = '<div class="table-scroll"><table class="md-table"><thead><tr>';
            headers.forEach((h, colIdx) => {
                const align = alignments[colIdx] || 'left';
                tableHtml += `<th style="text-align:${align}">${formatInline(h, mathTokens)}</th>`;
            });
            tableHtml += '</tr></thead><tbody>';

            bodyRows.forEach((row) => {
                tableHtml += '<tr>';
                for (let c = 0; c < headers.length; c++) {
                    const align = alignments[c] || 'left';
                    tableHtml += `<td style="text-align:${align}">${formatInline(row[c] || '', mathTokens)}</td>`;
                }
                tableHtml += '</tr>';
            });

            tableHtml += '</tbody></table></div>';
            html.push(tableHtml);
            continue;
        }

        // Dòng trống
        if (line.trim() === '') {
            i++;
            continue;
        }

        // Đoạn văn bản thường (gom các dòng liên tiếp không phải bảng/code)
        const paraLines = [];
        while (
            i < lines.length &&
            lines[i].trim() !== '' &&
            !lines[i].trim().startsWith('```') &&
            !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
        ) {
            paraLines.push(formatInline(lines[i], mathTokens));
            i++;
        }
        html.push(`<p>${paraLines.join('<br>')}</p>`);
    }

    return `<div class="md-content">${html.join('')}</div>`;
}

/**
 * Render HTML + tự động gọi KaTeX (nếu đã nạp) vào một DOM element
 */
export function renderRichContent(element, rawText) {
    element.innerHTML = markdownToSafeHtml(rawText);
    if (typeof window.renderMathInElement === 'function') {
        try {
            window.renderMathInElement(element, {
                delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '$', right: '$', display: false }
                ],
                throwOnError: false
            });
        } catch (_) { }
    }
}