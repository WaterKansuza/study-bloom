const DB_NAME = 'StudyBloomDB';
const DB_VERSION = 1;
const STORE_DECKS = 'decks';
const STORE_META = 'meta';

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_DECKS)) {
                db.createObjectStore(STORE_DECKS, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(STORE_META)) {
                db.createObjectStore(STORE_META, { keyPath: 'key' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function tx(storeName, mode, callback) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, mode);
        const store = transaction.objectStore(storeName);
        const req = callback(store);
        transaction.oncomplete = () => resolve(req?.result);
        transaction.onerror = () => reject(transaction.error);
    });
}

export async function getAllDecks() {
    const list = await tx(STORE_DECKS, 'readonly', (s) => s.getAll());
    return (list || []).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
}

export async function getDeck(id) {
    return tx(STORE_DECKS, 'readonly', (s) => s.get(id));
}

export async function saveDeck(deck) {
    const now = Date.now();
    const normalized = {
        id: deck.id || `deck-${now}-${Math.random().toString(36).slice(2, 7)}`,
        title: deck.title.trim(),
        source: deck.source || 'custom',
        createdAt: deck.createdAt || now,
        updatedAt: now,
        questions: deck.questions,
        stats: deck.stats || {
            completedCount: 0,
            wrongIds: [],
            scoreHistory: []
        }
    };
    await tx(STORE_DECKS, 'readwrite', (s) => s.put(normalized));
    return normalized;
}

export async function deleteDeck(id) {
    const deck = await getDeck(id);
    if (deck && deck.source === 'default') {
        const deleted = await getMeta('deletedDefaultIds', []);
        if (!deleted.includes(id)) {
            deleted.push(id);
            await setMeta('deletedDefaultIds', deleted);
        }
    }
    return tx(STORE_DECKS, 'readwrite', (s) => s.delete(id));
}

export async function getMeta(key, fallback = null) {
    const res = await tx(STORE_META, 'readonly', (s) => s.get(key));
    return res ? res.value : fallback;
}

export async function setMeta(key, value) {
    return tx(STORE_META, 'readwrite', (s) => s.put({ key, value }));
}

/**
 * Tự động nạp các file JSON mặc định trong thư mục questJSON/
 * Nếu người dùng đã xóa 1 đề mặc định, sẽ không tự nạp lại trừ khi khôi phục.
 */
export async function syncDefaultDecks(forceRestore = false) {
    try {
        if (forceRestore) {
            await setMeta('deletedDefaultIds', []);
        }
        const deletedIds = await getMeta('deletedDefaultIds', []);
        const indexResp = await fetch('./questJSON/index.json');
        if (!indexResp.ok) return 0;
        const manifest = await indexResp.json();
        let added = 0;

        for (const item of manifest) {
            if (!forceRestore && deletedIds.includes(item.id)) continue;
            const existing = await getDeck(item.id);
            if (existing) continue;

            const qResp = await fetch(`./questJSON/${item.file}`);
            if (!qResp.ok) continue;
            const raw = await qResp.json();
            const questions = normalizeQuestionsArray(Array.isArray(raw) ? raw : raw.questions);
            if (!questions.length) continue;

            await saveDeck({
                id: item.id,
                title: item.title || raw.title || item.file,
                source: 'default',
                questions
            });
            added++;
        }
        return added;
    } catch (_) {
        return 0;
    }
}

export function normalizeQuestionsArray(arr) {
    if (!Array.isArray(arr)) return [];
    return arr
        .filter((q) => q && q.question && Array.isArray(q.options) && q.options.length === 4 && q.answer)
        .map((q, idx) => ({
            id: q.id || `q-${idx}-${hashStr(q.question)}`,
            question: String(q.question).trim(),
            options: q.options.map((o) => String(o).trim()),
            answer: String(q.answer).trim()
        }));
}

function hashStr(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
        h = (h << 5) - h + str.charCodeAt(i);
        h |= 0;
    }
    return Math.abs(h).toString(36);
}

export async function exportAllBackup() {
    const decks = await getAllDecks();
    return JSON.stringify({ version: 1, exportedAt: Date.now(), decks }, null, 2);
}

export async function importBackup(jsonStr) {
    const data = JSON.parse(jsonStr);
    if (!data || !Array.isArray(data.decks)) {
        throw new Error('File sao lưu không hợp lệ.');
    }
    let count = 0;
    for (const d of data.decks) {
        if (d.title && Array.isArray(d.questions)) {
            await saveDeck(d);
            count++;
        }
    }
    return count;
}