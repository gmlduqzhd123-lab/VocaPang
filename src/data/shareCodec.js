const PACK_KEY = 'vocapang_custom_pack_v2';
const BEST_KEY = 'vocapang_best_score_v2';
const MAX_PAYLOAD = 32000;

function check(condition, message = '수업 링크의 형식이 올바르지 않아요. 새 링크를 받아 주세요.') {
    if (!condition) throw new Error(message);
}

function text(value, limit) {
    check(typeof value === 'string' && value.trim().length && value.length <= limit && !/[\r\n]/.test(value));
    return value;
}

export function validatePack(pack) {
    check(Array.isArray(pack?.words) && pack.words.length >= 3 && pack.words.length <= 500,
        '서로 다른 영어 단어를 3개 이상 500개 이하로 입력해 주세요.');
    const seen = new Set();
    const words = pack.words.map(w => {
        check(typeof w?.en === 'string' && /^[A-Z]{3,10}$/.test(w.en) && !seen.has(w.en));
        seen.add(w.en);
        return { en: w.en, ko: text(w.ko, 200), emoji: text(w.emoji, 64) };
    });
    return { id: text(pack.id ?? 'custom', 80), title: text(pack.title, 150), words };
}

export function parsePack(title, input) {
    const words = [];
    const seen = new Set();
    for (const [i, line] of input.split('\n').entries()) {
        if (!line.trim()) continue;
        // '글 복사'로 복사한 제목 줄도 그대로 붙여넣을 수 있다.
        if (i === 0 && line.startsWith('[보카팡 단어장]')) {
            title = line.slice('[보카팡 단어장]'.length).trim() || title;
            continue;
        }
        const [english, ko, emoji] = line.split(/[,:\t]/).map(part => part.trim());
        check(/^[a-zA-Z]{3,10}$/.test(english), (i + 1) + '번째 줄의 영어 단어를 알파벳 3~10자로 입력해 주세요.');
        const en = english.toUpperCase();
        if (seen.has(en)) continue;
        seen.add(en);
        check((ko?.length ?? 0) <= 200 && (emoji?.length ?? 0) <= 64,
            (i + 1) + '번째 줄의 뜻이나 이모지를 줄여 주세요.');
        words.push({ en, ko: ko || en, emoji: emoji || '🌟' });
    }
    check(title.trim().length <= 150, '단원 이름은 150자 이내로 입력해 주세요.');
    return validatePack({ id: 'custom', title: title.trim() || '선생님 맞춤 영단어장', words });
}

function lessonSettings({ mode, timeLimit, allowFreeMove }) {
    check(['easy', 'quiz', 'listen'].includes(mode));
    check([0, 60, 90, 120].includes(timeLimit));
    check(typeof allowFreeMove === 'boolean');
    return { mode, timeLimit, allowFreeMove };
}

// v1. UTF-8 JSON을 URL 안전 Base64로 변환한다. 점수와 기기별 소리 설정은 제외한다.
export function encodeLesson(pack, settings) {
    const { id, title, words } = validatePack(pack);
    const rows = words.map(w => [w.en, w.ko, w.emoji]);
    const bytes = new TextEncoder().encode(JSON.stringify([1, id, title, rows, lessonSettings(settings)]));
    check(bytes.length <= MAX_PAYLOAD * 3 / 4, '링크에 담기에는 단어장이 길어요. 글 복사를 이용해 주세요.');
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeLesson(payload) {
    check(typeof payload === 'string' && payload.length <= MAX_PAYLOAD && /^[\w-]+$/.test(payload));
    const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    check(Array.isArray(data) && data.length === 5 && data[0] === 1 && Array.isArray(data[3]));
    const [, id, title, rows, settings] = data;
    const words = rows.map(row => {
        check(Array.isArray(row) && row.length === 3);
        return { en: row[0], ko: row[1], emoji: row[2] };
    });
    return { currentPack: validatePack({ id, title, words }), ...lessonSettings(settings) };
}

export function lessonURL(base, pack, settings) {
    const url = new URL('./', base);
    url.hash = 'lesson=' + encodeLesson(pack, settings);
    return url.href;
}

// 읽기와 쓰기 모두 차단될 수 있다. 손상된 단어장이 최고 점수에 영향을 주지 않도록 따로 읽는다.
export function loadStorage(storage) {
    const saved = {};
    try {
        const best = Number((storage ?? globalThis.localStorage).getItem(BEST_KEY));
        if (Number.isSafeInteger(best) && best >= 0) saved.bestScore = best;
    } catch {}
    try {
        const raw = (storage ?? globalThis.localStorage).getItem(PACK_KEY);
        if (raw) saved.currentPack = validatePack(JSON.parse(raw));
    } catch {}
    return saved;
}

function write(key, value, storage) {
    try {
        (storage ?? globalThis.localStorage).setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

export function savePackToStorage(pack, storage) {
    return write(PACK_KEY, JSON.stringify(validatePack(pack)), storage);
}

export function saveBestScore(score, storage) {
    return write(BEST_KEY, String(score), storage);
}
