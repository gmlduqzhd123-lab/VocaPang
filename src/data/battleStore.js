import { RIVALS, MODES } from '../core/battleEngine.js';

const KEY = 'vocapang_league_v1';
const validRival = i => Number.isInteger(i) && i >= 0 && i < RIVALS.length;
const validCount = n => Number.isSafeInteger(n) && n >= 0;

// 대결 기록에는 학생 정보, 단어 목록, 수업 링크를 넣지 않는다.
export function loadLeague(storage) {
    const league = { wins: RIVALS.map(() => 0), games: 0, outfit: null, records: [] };
    try {
        const raw = JSON.parse((storage ?? globalThis.localStorage).getItem(KEY));
        league.wins = league.wins.map((_, i) => validCount(raw?.wins?.[i]) ? raw.wins[i] : 0);
        if (validCount(raw?.games)) league.games = raw.games;
        if (validRival(raw?.outfit) && league.wins[raw.outfit]) league.outfit = raw.outfit;
        if (Array.isArray(raw?.records)) {
            league.records = raw.records.filter(r => validRival(r?.rival) && typeof r.won === 'boolean'
                && typeof r.mode === 'string' && Object.hasOwn(MODES, r.mode)
                && [r.mine, r.theirs, r.date, r.words].every(validCount) && r.date < 8.64e15)
                .slice(0, 12).map(({ mode, rival, won, mine, theirs, date, words }) =>
                    ({ mode, rival, won, mine, theirs, date, words }));
        }
    } catch { /* 저장을 막은 기기에서도 대결할 수 있다. */ }
    return league;
}

export function saveLeague(league, storage) {
    try {
        (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(league));
        return true;
    } catch { return false; }
}

export function finishLeague(league, result) {
    const wins = [...league.wins];
    if (result.won) wins[result.rival]++;
    return { ...league, wins, games: league.games + 1, records: [result, ...league.records].slice(0, 12) };
}
