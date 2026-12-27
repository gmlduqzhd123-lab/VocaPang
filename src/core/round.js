import { collectBlast } from './specials.js';
import { scoreRound } from './scoreEngine.js';
import { advanceMission, activeTargets, drawTargets } from './mission.js';
import { refillRound } from './refill.js';

// 게임과 밸런스 검사는 같은 경로로 한 단계의 폭발, 보상과 다음 보드를 계산한다.
export function resolveRound(state, matches, chainLevel, power, rng) {
    const blast = collectBlast(state.grid, matches, power);
    const score = scoreRound(state, matches, blast, chainLevel);
    const mission = advanceMission(state, score.clearedTargetIndices);
    const completed = mission.missions > state.missions;
    const words = state.currentPack.words;
    const newTargets = completed ? drawTargets(words, rng, score.updates.clearedWordsMap) : null;
    const grid = refillRound(state.grid, {
        words, targets: newTargets ?? activeTargets({ ...mission, targets: state.targets }),
        timeLimit: state.timeLimit, cells: blast.cells, chainLevel, spawnSpecial: score.spawnSpecial,
        isFever: state.isFever || score.startFever, matchedWords: matches.map(m => m.wordObj.en),
    }, rng);
    return { ...score, updates: { ...score.updates, ...mission }, blast, grid, newTargets };
}
