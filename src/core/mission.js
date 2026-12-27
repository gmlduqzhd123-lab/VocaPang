import { setInfo } from '../data/presets.js';
import { bossGroup } from './library.js';

export function missionTheme(pack) {
    const info = setInfo(pack);
    if (info) return [info.icon, info.mission];
    if (bossGroup(pack.id)) return ['👑', '보스 도전'];
    if (pack.id === 'mix') return ['🎲', '혼합 단어 찾기'];
    if (/^weak-[3-6]$/.test(pack.id)) return ['💡', '약한 단어 복습'];
    if (/^random-[3-6]$/.test(pack.id)) return ['🎯', '학년 총정리'];
    return ['🎁', '단어 보물 찾기'];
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
