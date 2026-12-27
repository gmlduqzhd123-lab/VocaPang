import { COMBO_WINDOW_MS } from '../state.js';

export const FEVER_MS = 10000;

export function specialReward(match) {
    const length = match.wordObj.en.length;
    if (length < 4) return null;
    return {
        type: length === 4 ? 'bomb' : 'bolt',
        pos: match.cells[Math.floor(length / 2)],
    };
}

// 한 번의 폭발 단위로 정산한다. 피버를 시작한 폭발에는 배수를 소급하지 않는다.
export function scoreRound(previous, matches, blast, chainLevel = 1) {
    const combo = previous.combo + 1;
    const clearedWordsMap = { ...previous.clearedWordsMap };
    const clearedTargetIndices = new Set();
    let base = blast.hasSpecial ? 100 : 0;
    for (const { wordObj } of matches) {
        const { en } = wordObj;
        const count = (clearedWordsMap[en]?.count ?? 0) + 1;
        clearedWordsMap[en] = { wordObj, count };
        base += en.length * 40;
        const index = previous.targets.findIndex(t => t.en === en);
        if (index >= 0 && !clearedTargetIndices.has(index)) {
            clearedTargetIndices.add(index);
            base += 120;
        }
    }
    const multiplier = 1 + Math.min(combo - 1, 8) * 0.25;
    const gainedScore = Math.round(base * multiplier * (previous.isFever ? 2 : 1));
    const timeBonus = previous.timeLimit > 0 ? blast.timeBonus : 0;
    const feverGauge = Math.min(100, previous.feverGauge + 22 + (chainLevel - 1) * 14);
    return {
        updates: {
            combo, comboRemainMs: COMBO_WINDOW_MS, maxCombo: Math.max(previous.maxCombo, combo),
            score: previous.score + gainedScore, timeLeft: previous.timeLeft + timeBonus,
            totalClearedCount: previous.totalClearedCount + matches.length, clearedWordsMap,
            feverGauge,
        },
        startFever: !previous.isFever && feverGauge === 100,
        gainedScore, timeBonus, clearedTargetIndices: [...clearedTargetIndices],
        spawnSpecial: specialReward(matches[0]),
    };
}

export function resultBadge(score, cleared) {
    if (cleared >= 10 || score >= 1800) return { stars: '⭐⭐⭐', badge: '👑 보카팡 영어 대마왕!' };
    if (cleared >= 5 || score >= 800) return { stars: '⭐⭐', badge: '🚀 쑥쑥 자라는 스펠링 박사!' };
    return { stars: '⭐', badge: '🌱 반짝반짝 영어 새싹!' };
}
