import { initBoard, swapTiles, findWordMatches, findOneSwapHints } from './boardEngine.js';
import { activeTargets, drawTargets } from './mission.js';
import { swapPower, collectBlast } from './specials.js';
import { resolveRound } from './round.js';
import { FEVER_MS, scoreRound } from './scoreEngine.js';
import { remixBoard } from './refill.js';

export const RIVALS = [
    { name: '삐약이', level: '입문', range: [12, 16], style: '천천히 한 단어씩 찾아요.', prize: '🌱', gift: '새싹 배지', hello: '같이 한 단어씩 찾아보자!' },
    { name: '토리', level: '쉬움', range: [9, 12], style: '짧은 단어부터 찾아요.', prize: '🎀', gift: '리본', hello: '깡충! 내가 먼저 찾을 거야!' },
    { name: '판다몽', level: '보통', range: [6, 9], style: '목표 단어와 콤보를 노려요.', prize: '🎩', gift: '탐험가 모자', hello: '오늘은 몇 콤보까지 갈까?' },
    { name: '루루', level: '어려움', range: [4, 6], style: '아이템 조합과 큰 폭발을 노려요.', prize: '👓', gift: '챔피언 안경', hello: '내 비밀은 아이템 조합이야!' },
    { name: '드라팡', level: '최고', range: [2.5, 4], style: '다음 수와 연쇄까지 예상해요.', prize: '👑', gift: '황금 왕관', hello: '피버 타임을 기대해!' },
];

export const MODES = {
    score: ['🏆', '점수전', '같은 판에서 출발해요. 콤보와 피버로 더 높은 점수를 얻으세요!'],
    attack: ['⚔️', '공격전', '단어를 직접 두 번 만들면 아이템을 쓸 수 있어요. 공격하거나 방어하세요!'],
    speed: ['⚡', '스피드전', '한 번의 교환으로 목표 단어를 먼저 완성하세요. 5문제 중 별을 더 많이 모으면 승리!'],
    team: ['🏫', '우리 반', '한 명씩 번갈아 도전해요. 먼저 맞히면 상대 체력이 줄어요. 5글자 이상은 두 칸!'],
};

export function moveDelay(level, random, length = 0) {
    const [lo, hi] = RIVALS[level].range;
    return Math.round((lo + random() * (hi - lo) + Math.max(0, length - 6) * .85) * 1000);
}

// 출발할 때만 같은 보드와 목표를 복제한다. 양쪽 시계는 같으며 추가 시간 블록은 없다.
export function startPair(currentPack, random) {
    const { words } = currentPack;
    const targets = drawTargets(words, random);
    const grid = initBoard({ words, targets }, random);
    const player = () => ({
        currentPack, grid: grid.map(row => row.map(tile => ({ ...tile }))), targets: [...targets],
        timeLimit: 0, timeLeft: 0, score: 0, combo: 0, maxCombo: 0, comboRemainMs: 0,
        feverGauge: 0, feverRemainMs: 0, isFever: false, doneTargets: [], missions: 0, magnets: 0,
        totalClearedCount: 0, clearedWordsMap: {}, direct: [], energy: 0, shield: false,
        immuneMs: 0, effect: null,
    });
    return [player(), player()];
}

export function elapse(player, ms) {
    const remaining = n => Math.max(0, n - ms);
    const comboRemainMs = remaining(player.comboRemainMs);
    const feverRemainMs = remaining(player.feverRemainMs);
    const effect = player.effect;
    return {
        ...player, comboRemainMs, combo: comboRemainMs ? player.combo : 0,
        feverRemainMs, isFever: feverRemainMs > 0,
        feverGauge: player.isFever && !feverRemainMs ? 0 : player.feverGauge,
        immuneMs: remaining(player.immuneMs),
        effect: effect?.ms > ms ? { ...effect, ms: effect.ms - ms } : null,
    };
}

export const cellIds = ({ r1, c1, r2, c2 }, n) => [r1 * n + c1, r2 * n + c2];
export const blocked = (p, move) => p.effect?.id === 'ice' &&
    cellIds(move, p.grid.length).some(id => p.effect.cells.includes(id));

export function legalHints(p) {
    return findOneSwapHints(p.grid, p.currentPack.words, activeTargets(p)).filter(m => !blocked(p, m));
}

function examine(p, move) {
    const { r1, c1, r2, c2 } = move;
    const grid = swapTiles(p.grid, r1, c1, r2, c2);
    const power = swapPower(grid, { r: r1, c: c1 }, { r: r2, c: c2 });
    return { grid, power, matches: findWordMatches(grid, p.currentPack.words) };
}

function specialMoves(p) {
    const moves = [];
    p.grid.forEach((row, r1) => row.forEach((_, c1) => {
        for (const [r2, c2] of [[r1, c1 + 1], [r1 + 1, c1]]) {
            if (!p.grid[r2]?.[c2]) continue;
            const m = { r1, c1, r2, c2 };
            if (!blocked(p, m) && swapPower(p.grid, { r: r1, c: c1 }, { r: r2, c: c2 })) moves.push(m);
        }
    }));
    return moves;
}

export function chooseMove(p, level, random) {
    let moves = legalHints(p);
    if (!moves.length) return null;
    if (level === 0) return moves[Math.floor(random() * moves.length)];
    if (level === 1) return moves.sort((a, b) => a.word.length - b.word.length)[0];
    if (level >= 3) {
        const seen = new Set(moves.map(m => cellIds(m, p.grid.length).join()));
        moves = moves.concat(specialMoves(p).filter(m => !seen.has(cellIds(m, p.grid.length).join())));
    }
    const candidates = moves.map(move => {
        const { grid, matches, power } = examine(p, move);
        const blast = collectBlast(grid, matches, power);
        const score = scoreRound(p, matches, blast, 1);
        let value = score.gainedScore + score.clearedTargetIndices.length * 220;
        if (level >= 3) value += blast.cells.length * 14 + (power ? 230 : 0);
        return { move, value, grid, matches, power };
    }).sort((a, b) => b.value - a.value);
    if (level === 4) {
        // 가상의 보충 결과로 상위 세 수만 비교한다. 실전 난수를 미리 읽지 않는다.
        for (const candidate of candidates.slice(0, 3)) {
            const { grid, matches, power } = candidate;
            const next = resolveRound({ ...p, grid }, matches, 1, power, random);
            const chain = findWordMatches(next.grid, p.currentPack.words);
            const following = findOneSwapHints(next.grid, p.currentPack.words, next.newTargets ?? activeTargets(p));
            candidate.value += chain.length * 220 + (following[0]?.priority ?? 0) * 10 + (next.startFever ? 160 : 0);
        }
        candidates.sort((a, b) => b.value - a.value);
    }
    return candidates[0].move;
}

export function rescue(p, random, force = false) {
    if (!force && legalHints(p).length) return p;
    const grid = remixBoard(p.grid, { words: p.currentPack.words, targets: activeTargets(p) }, random);
    const next = { ...p, grid };
    if (!legalHints(next).length) next.effect = null;
    return next;
}

// 학생과 AI가 같은 규칙으로 교환, 특수 조합, 목표 교체, 연쇄와 피버를 정산한다.
export function exchange(p, move, random, free = false) {
    if (blocked(p, move)) return null;
    let { grid, matches, power } = examine(p, move);
    if (!matches.length && !power && !free) return null;
    const direct = matches.map(m => m.wordObj.en);
    const rounds = [];
    const energy = direct.length ? Math.min(100, p.energy + (p.effect?.id === 'slow' ? 25 : 50)) : p.energy;
    let player = { ...p, grid, energy, direct: [...new Set([...p.direct, ...direct])] };
    for (let chain = 1; matches.length || power; chain++) {
        if (chain > 20) {
            player = rescue(player, random, true);
            break;
        }
        const round = resolveRound(player, matches, chain, power, random);
        rounds.push({ grid: player.grid, cells: round.blast.cells, points: round.gainedScore,
            word: matches[0]?.wordObj.en, combo: round.blast.combo, special: round.spawnSpecial?.type });
        player = { ...player, grid: round.grid, ...round.updates };
        if (round.newTargets) Object.assign(player, { targets: round.newTargets, doneTargets: [] });
        if (round.startFever) Object.assign(player, { isFever: true, feverRemainMs: FEVER_MS });
        power = null;
        matches = findWordMatches(player.grid, p.currentPack.words);
    }
    return { player: rescue(player, random), direct, rounds };
}

// 스피드전과 학급전은 한 문제에 한 철자만 판정한다. 다른 철자의 우연한 완성은 무효다.
export function challenge(word, random, fillerWords = [word]) {
    const grid = initBoard({ words: [word], targets: [word], fillerWords }, random);
    return { word, grid, hints: findOneSwapHints(grid, [word]) };
}

export function solve(problem, move) {
    const { r1, c1, r2, c2 } = move;
    const grid = swapTiles(problem.grid, r1, c1, r2, c2);
    const match = findWordMatches(grid, [problem.word])[0];
    return match ? { grid, cells: match.cells } : null;
}

export function questionList(words, n, random) {
    const list = [];
    while (list.length < n) {
        const pool = [...words];
        while (pool.length && list.length < n) {
            const idx = Math.floor(random() * pool.length);
            const i = pool.length > 1 && pool[idx] === list.at(-1) ? (idx + 1) % pool.length : idx;
            list.push(pool.splice(i, 1)[0]);
        }
    }
    return list;
}

export const damage = word => word.en.length >= 5 ? 2 : 1;

export function settleQuestion(match, human) {
    const { mode, problem, points, turn, questions, sudden } = match;
    const gained = mode === 'team' ? damage(problem.word) : 1;
    const next = [...points];
    next[human ? 0 : 1] += gained;
    return { points: next, winner: sudden ? Number(!human) :
        turn + 1 < questions.length || next[0] === next[1] ? null : Number(next[1] > next[0]) };
}

export function reviewWords(pack, mine, rival) {
    return pack.words.filter(w => rival.includes(w.en) && !mine.includes(w.en));
}
