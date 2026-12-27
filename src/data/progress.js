const KEY = 'vocapang_stickers_v1';
export const ACHIEVEMENTS = [
    ['first', '🥚', '첫 단어', '직접 1단어 완성'],
    ['ten', '🐥', '단어 탐험가', '누적 10단어 완성'],
    ['fever', '🔥', '뜨거운 열정', '피버 타임 시작'],
    ['combo', '💥', '연속 팡팡', '5콤보 달성'],
    ['six', '🌈', '긴 단어 박사', '6글자 이상 직접 완성'],
    ['pack', '🏅', '한 권 끝!', '단어장 한 권 전부 수집'],
];

export const mastery = count => !count ? 0 : count >= 5 ? 3 : count >= 3 ? 2 : 1;

// 직접 맞힌 철자와 횟수만 기기에 보관한다. 공유 단어장의 이름, 뜻, 그림은 저장하지 않는다.
export function loadProgress(storage) {
    const progress = { words: {}, badges: [] };
    try {
        const raw = JSON.parse((storage ?? globalThis.localStorage).getItem(KEY));
        for (const [word, count] of Object.entries(raw?.words ?? {})) {
            if (/^[A-Z]{3,10}$/.test(word) && Number.isSafeInteger(count) && count > 0) {
                progress.words[word] = count;
            }
        }
        if (Array.isArray(raw?.badges)) {
            progress.badges = ACHIEVEMENTS.map(([id]) => id).filter(id => raw.badges.includes(id));
        }
    } catch { /* 읽기 차단과 손상된 저장 데이터 */ }
    return progress;
}

export function saveProgress(progress, storage) {
    try {
        (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(progress));
        return true;
    } catch {
        return false;
    }
}

export function recordProgress(previous, directWords, pack, combo, isFever) {
    const words = { ...previous.words };
    for (const en of directWords) words[en] = Math.min(Number.MAX_SAFE_INTEGER, (words[en] ?? 0) + 1);
    const total = Object.values(words).reduce((n, count) => n + count, 0);
    const earned = {
        first: total > 0, ten: total >= 10, fever: isFever, combo: combo >= 5,
        six: directWords.some(word => word.length >= 6),
        pack: pack.words.length > 0 && pack.words.every(w => words[w.en]),
    };
    const unlocked = ACHIEVEMENTS.map(([id]) => id).filter(id => earned[id] && !previous.badges.includes(id));
    return { progress: { words, badges: [...previous.badges, ...unlocked] }, unlocked };
}
