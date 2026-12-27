import { WORD_PRESETS } from '../data/presets.js';

const themes = {
    g3_animals: ['🐾', '동물 친구 구출'],
    g3_fruits: ['🧺', '과일 바구니 채우기'],
    g4_school: ['🎒', '학교 가방 꾸리기'],
    g4_colors: ['🌈', '무지개 완성하기'],
    g5_actions: ['🏅', '운동회 도전'],
    g6_world: ['🌟', '꿈의 별 모으기'],
};

// 기존 수업 링크와 편집기에서 적용한 프리셋은 id가 custom일 수 있다.
export function missionTheme(pack) {
    const preset = WORD_PRESETS.find(p => p.id === pack.id || p.title === pack.title);
    return themes[preset?.id] ?? ['🎁', '단어 보물 찾기'];
}

export function drawTargets(words, rng, collected = {}) {
    const pool = [...words];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.sort((a, b) => (collected[a.en]?.count ?? 0) - (collected[b.en]?.count ?? 0)).slice(0, 3);
}

export function advanceMission(state, clearedIndices) {
    const done = new Set(state.doneTargets);
    for (const i of clearedIndices) done.add(state.targets[i].en);
    const complete = state.doneTargets.length < state.targets.length && done.size === state.targets.length;
    return {
        doneTargets: [...done],
        missions: state.missions + Number(complete),
        magnets: state.magnets + Number(complete),
    };
}

export function activeTargets({ targets, doneTargets }) {
    return targets.filter(t => !doneTargets.includes(t.en));
}
