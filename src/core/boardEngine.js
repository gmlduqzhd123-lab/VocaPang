import { ROWS, COLS } from '../state.js';

const pick = (items, random) => items[Math.floor(random() * items.length)];
const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));
const lettersOf = words => words.flatMap(w => [...w.en]);
const tile = (letter, special = null, isNew = true) => ({ letter, special, isNew });

export function swapTiles(grid, r1, c1, r2, c2) {
    if (!grid[r1]?.[c1] || !grid[r2]?.[c2] || Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) {
        throw new RangeError('상하좌우 이웃 타일만 바꿀 수 있습니다.');
    }
    const next = grid.map(row => row.slice());
    next[r1][c1] = grid[r2][c2];
    next[r2][c2] = grid[r1][c1];
    return next;
}

// 오른쪽과 아래쪽으로만 읽는다. 겹치는 단어와 같은 단어의 다른 위치도 모두 기록한다.
export function findWordMatches(grid, words) {
    const matches = [];
    function scan(line, dir, index) {
        const text = line.map(cell => cell?.letter ?? ' ').join('');
        for (const wordObj of words) {
            const { en } = wordObj;
            if (!en) continue;
            for (let start = text.indexOf(en); start >= 0; start = text.indexOf(en, start + 1)) {
                const cells = Array.from({ length: en.length }, (_, i) => dir === 'H'
                    ? { r: index, c: start + i } : { r: start + i, c: index });
                matches.push({ wordObj, cells, dir });
            }
        }
    }
    grid.forEach((row, r) => scan(row, 'H', r));
    grid[0].forEach((_, c) => scan(grid.map(row => row[c]), 'V', c));
    return matches.sort((a, b) => b.wordObj.en.length - a.wordObj.en.length);
}

export function findOneSwapHints(grid, words, targets = []) {
    const hints = [];
    const targetSet = new Set(targets.map(t => t.en));
    for (let r1 = 0; r1 < ROWS; r1++) {
        for (let c1 = 0; c1 < COLS; c1++) {
            if (!grid[r1][c1]) continue;
            for (const [r2, c2] of [[r1, c1 + 1], [r1 + 1, c1]]) {
                if (!grid[r2]?.[c2] || grid[r1][c1].letter === grid[r2][c2].letter) continue;
                const moved = swapTiles(grid, r1, c1, r2, c2);
                const found = findWordMatches(moved, words).filter(m =>
                    m.cells.some(({ r, c }) => (r === r1 && c === c1) || (r === r2 && c === c2)));
                if (!found.length) continue;
                const target = found.find(m => targetSet.has(m.wordObj.en));
                const word = (target ?? found[0]).wordObj.en;
                hints.push({ r1, c1, r2, c2, word, priority: (target ? 10 : 0) + word.length });
            }
        }
    }
    return hints.sort((a, b) => b.priority - a.priority);
}

export function isStuck(grid, words) {
    return findOneSwapHints(grid, words).length === 0;
}

// 비어 있는 칸에만 패턴을 심는다. 배치할 곳이 없으면 null을 반환한다.
export function trySeedWordPattern(grid, word, pool, random) {
    if (!/^[A-Z]{3,6}$/.test(word)) return null;
    const swap = random() < 0.5;
    const horizontal = random() < 0.55;
    for (let attempt = 0; attempt < 24; attempt++) {
        const r = Math.floor(random() * (horizontal ? ROWS : ROWS - word.length + 1));
        const c = Math.floor(random() * (horizontal ? COLS - word.length + 1 : COLS));
        const cells = Array.from(word, (_, i) => horizontal ? [r, c + i] : [r + i, c]);
        if (cells.some(([y, x]) => grid[y][x])) continue;
        const next = grid.map(row => row.slice());
        const chars = [...word];
        const pairs = chars.map((_, i) => i).filter(i => i + 1 < chars.length && chars[i] !== chars[i + 1]);
        if (swap && pairs.length) {
            // 순서 교정형. 같은 두 글자를 맞바꾸는 무효 패턴은 제외한다.
            const i = pick(pairs, random);
            [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
        } else {
            // 십자형. 빈자리에 필요한 글자를 수직 방향 이웃 칸에 놓는다.
            const i = Math.floor(random() * word.length);
            const [y, x] = cells[i];
            const donors = [-1, 1].map(d => horizontal ? [y + d, x] : [y, x + d])
                .filter(([row, col]) => grid[row]?.[col] === null);
            if (!donors.length) continue;
            const [row, col] = pick(donors, random);
            next[row][col] = tile(chars[i]);
            chars[i] = pick(pool.filter(ch => ch !== chars[i]), random) ?? (chars[i] === 'A' ? 'E' : 'A');
        }
        cells.forEach(([y, x], i) => { next[y][x] = tile(chars[i]); });
        return next;
    }
    return null;
}

// 반복 글자가 많은 단어장이라도 이미 완성된 단어로 시작하지 않는다.
// 가장 짧은 단어의 가운데 한 칸을 비우고, 단어가 생기지 않는 글자로 채운다.
function fallbackBoard(words, pool, isShuffle) {
    const grid = emptyBoard();
    const { en } = words.reduce((a, b) => a.en.length <= b.en.length ? a : b);
    const hole = Math.floor(en.length / 2);
    [...en].forEach((letter, c) => { grid[c === hole ? 1 : 0][c] = tile(letter); });
    const alphabet = new Set([...pool, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (grid[r][c]) continue;
            for (const letter of alphabet) {
                grid[r][c] = tile(letter, null, isShuffle);
                if (!findWordMatches(grid, words).length) break;
                grid[r][c] = null;
            }
            if (!grid[r][c]) throw new RangeError('단어장에 서로 다른 철자의 단어를 추가해 주세요.');
        }
    }
    return grid;
}

export function initBoard({ words, targets = [], timeLimit = 0, isShuffle = false }, random) {
    const pool = lettersOf(words);
    let grid;
    for (let retry = 0; retry < 8; retry++) {
        let candidate = emptyBoard();
        let seeded = 0;
        for (const { en } of [...targets, ...words]) {
            const result = trySeedWordPattern(candidate, en, pool, random);
            if (result) {
                candidate = result;
                if (++seeded === 3) break;
            }
        }
        for (const row of candidate) {
            for (let c = 0; c < COLS; c++) row[c] ??= tile(pick(pool, random), null, isShuffle);
        }
        for (let fix = 0; fix < 10; fix++) {
            const match = findWordMatches(candidate, words)[0];
            if (!match) break;
            const { r, c } = match.cells[Math.floor(match.cells.length / 2)];
            const alternatives = pool.filter(ch => ch !== candidate[r][c].letter);
            if (!alternatives.length) break;
            candidate[r][c] = tile(pick(alternatives, random), null, isShuffle);
        }
        if (!findWordMatches(candidate, words).length && !isStuck(candidate, words)) {
            grid = candidate;
            break;
        }
    }
    grid ??= fallbackBoard(words, pool, isShuffle);
    if (timeLimit > 0) pick(pick(grid, random), random).special = 'time';
    return grid;
}

// 같은 칸을 지나는 단어는 각각 점수에 반영하되, 칸과 타임 보상은 한 번만 센다.
export function collectBlast(grid, matches) {
    const cells = new Map();
    let hasSpecial = false;
    const clocks = new Set();
    function add(r, c) {
        if (grid[r]?.[c]) cells.set(r * COLS + c, { r, c });
    }
    for (const match of matches) {
        for (const { r, c } of match.cells) {
            const special = grid[r][c].special;
            if (special === 'time') clocks.add(r * COLS + c);
            add(r, c);
            if (special === 'bomb') {
                hasSpecial = true;
                for (let y = r - 1; y <= r + 1; y++) {
                    for (let x = c - 1; x <= c + 1; x++) add(y, x);
                }
            } else if (special === 'bolt') {
                hasSpecial = true;
                if (match.dir === 'H') {
                    for (let y = 0; y < ROWS; y++) add(y, c);
                } else {
                    for (let x = 0; x < COLS; x++) add(r, x);
                }
            }
        }
    }
    return { cells: [...cells.values()], hasSpecial, timeBonus: clocks.size * 4 };
}

function pickSmartLetter(grid, targets, pool, random) {
    const counts = {};
    for (const t of grid.flat()) {
        if (t) counts[t.letter] = (counts[t.letter] ?? 0) + 1;
    }
    const needed = [];
    for (const { en } of targets) {
        const required = {};
        for (const ch of en) required[ch] = (required[ch] ?? 0) + 1;
        for (const [ch, n] of Object.entries(required)) {
            if ((counts[ch] ?? 0) <= n) needed.push(ch);
        }
    }
    return pick(needed.length && random() < 0.62 ? needed : pool, random);
}

export function applyGravityAndRefill(grid, { words, targets, timeLimit, cells = [], spawnSpecial }, random) {
    const next = grid.map(row => row.slice());
    const pool = lettersOf(words);
    const refill = () => pickSmartLetter(next, targets, pool, random);
    for (const { r, c } of cells) next[r][c] = null;
    if (spawnSpecial) {
        const { r, c } = spawnSpecial.pos;
        next[r][c] = tile(refill(), spawnSpecial.type);
    }
    for (let c = 0; c < COLS; c++) {
        let write = ROWS - 1;
        for (let r = ROWS - 1; r >= 0; r--) {
            if (!next[r][c]) continue;
            const rewarded = spawnSpecial?.pos.r === r && spawnSpecial.pos.c === c;
            next[write][c] = { ...next[r][c], isNew: write !== r || rewarded };
            if (write !== r) next[r][c] = null;
            write--;
        }
        while (write >= 0) {
            const ch = refill();
            next[write--][c] = tile(ch, timeLimit > 0 && random() < 0.045 ? 'time' : null);
        }
    }
    return next;
}
