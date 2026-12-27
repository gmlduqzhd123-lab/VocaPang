import { applyGravityAndRefill, findOneSwapHints, findWordMatches, initBoard, trySeedWordPattern } from './boardEngine.js';

const pick = (items, rng) => items[Math.floor(rng() * items.length)];

// 위에서 새로 내려오는 타일만으로 연결할 수 있는 가로·세로 구간.
function landingLanes(cells, size) {
    const heights = Array(size).fill(0);
    for (const cell of cells) heights[cell.c]++;
    const lanes = [];
    for (let c = 0; c < size; c++) {
        if (heights[c] >= 3) lanes.push(Array.from({ length: heights[c] }, (_, r) => ({ r, c })));
    }
    for (let r = 0; r < size; r++) {
        let row = [];
        for (let c = 0; c <= size; c++) {
            if (heights[c] > r) row.push({ r, c });
            else {
                if (row.length >= 3) lanes.push(row);
                row = [];
            }
        }
    }
    return lanes;
}

function plant(grid, lane, en, completed, rng) {
    const start = Math.floor(rng() * (lane.length - en.length + 1));
    const chars = [...en];
    if (!completed) {
        const pairs = chars.map((_, i) => i).filter(i => i > 0 && chars[i] !== chars[i - 1]);
        if (!pairs.length) return null;
        const i = pick(pairs, rng);
        [chars[i - 1], chars[i]] = [chars[i], chars[i - 1]];
    }
    const next = grid.map(row => row.slice());
    chars.forEach((letter, i) => {
        const { r, c } = lane[start + i];
        next[r][c] = { ...grid[r][c], letter };
    });
    return next;
}

// 자연 연쇄를 먼저 존중한다. 보조 연쇄는 첫 폭발에만 허용한다.
function guideRefill(grid, options, rng) {
    const { words, targets, cells, chainLevel, isFever, matchedWords } = options;
    if (findWordMatches(grid, words).length) return grid;
    const auto = chainLevel === 1 && matchedWords.length && rng() < (isFever ? .34 : .23);
    const hints = findOneSwapHints(grid, words, targets);
    const targetHint = hints.some(h => targets.some(t => t.en === h.word));
    if (!auto && hints.length && (targetHint || (!isFever && rng() < .35))) return grid;
    const lanes = landingLanes(cells, grid.length);
    const max = Math.max(0, ...lanes.map(l => l.length));
    const eligible = w => w.en.length <= max && !matchedWords.includes(w.en);
    const objectives = targets.filter(eligible);
    const others = words.filter(eligible);
    const pool = !auto && objectives.length ? objectives : others;
    if (!pool.length && (auto || hints.length)) return grid;
    const choices = pool.length ? pool : words.filter(w => w.en.length <= max);
    for (let i = 0; i < 8 && choices.length; i++) {
        const { en } = pick(choices, rng);
        const lane = pick(lanes.filter(l => l.length >= en.length), rng);
        const next = plant(grid, lane, en, auto, rng);
        if (next && (auto || !findWordMatches(next, words).length)) return next;
    }
    return grid;
}

export function refillRound(grid, options, rng) {
    // 보상 아이템을 글자와 분리해 배치하면 기존 열의 낙하 순서를 보존할 수 있다.
    const { words, targets, spawnSpecial, isFever, cells } = options;
    const landed = applyGravityAndRefill(grid, { ...options, spawnSpecial: null }, rng);
    const next = guideRefill(landed, options, rng);
    const reward = spawnSpecial ?? (isFever && rng() < .36 ? { type: 'bomb', pos: pick(cells, rng) } : null);
    if (!reward) return next;
    // 보상은 다른 아이템을 덮지 않는다. 피버 중에는 폭발 중심에 우선 배치한다.
    const free = next.flatMap((row, r) => row.map((t, c) => !t.special && { r, c }).filter(Boolean));
    if (!free.length) return next;
    const { r, c } = reward.pos;
    const pos = !next[r][c].special && rng() < (isFever ? .65 : .08) ? reward.pos : pick(free, rng);
    next[pos.r][pos.c] = { ...next[pos.r][pos.c], special: reward.type, awarded: true };
    return next;
}

// 자석은 아직 못 찾은 목표 한 개를 한 번의 교환으로 완성할 수 있게 모은다.
export function magnetBoard(grid, words, targets, rng) {
    if (!targets.length) return null;
    const size = grid.length;
    const remaining = [...targets];
    while (remaining.length) {
        const [word] = remaining.splice(Math.floor(rng() * remaining.length), 1);
        for (let i = 0; i < size * 2; i++) {
            const line = i < size ? Array.from({ length: size }, (_, c) => ({ r: i, c }))
                : Array.from({ length: size }, (_, r) => ({ r, c: i - size }));
            const next = plant(grid, line, word.en, false, rng);
            if (next && !findWordMatches(next, words).length) return next;
        }
        // AAA처럼 같은 글자끼리 바꿀 수 없는 경우 수직 이웃의 글자를 가져오도록 놓는다.
        const empty = grid.map(row => row.map(() => null));
        const pool = words.flatMap(w => [...w.en]);
        for (let i = 0; i < 12; i++) {
            const pattern = trySeedWordPattern(empty, word.en, pool, rng);
            if (!pattern) continue;
            const next = grid.map((row, r) => row.map((t, c) =>
                pattern[r][c] ? { ...t, letter: pattern[r][c].letter } : t));
            if (!findWordMatches(next, words).length) return next;
        }
    }
    return null;
}

// 자동 복구로 이미 얻은 특수 블록이 사라지지 않도록 한다.
export function remixBoard(grid, options, rng) {
    const size = grid.length;
    const next = initBoard({ ...options, isShuffle: true, timeLimit: 0 }, rng);
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) next[r][c].special = grid[r][c].special;
    }
    return next;
}
