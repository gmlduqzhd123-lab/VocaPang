import { ROWS, COLS } from '../state.js';

const pick = (items, random) => items[Math.floor(random() * items.length)];
export const boardSize = words => Math.max(ROWS, COLS, ...words.map(w => w.en.length));
const emptyBoard = size => Array.from({ length: size }, () => Array(size).fill(null));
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
    // 교환으로 달라지는 가로·세로 세 줄만 검사한다. 교환 지점을 지나지 않는 기존 단어는 제외한다.
    const char = cell => cell?.letter ?? ' ';
    const rows = grid.map(row => row.map(char).join(''));
    const cols = grid[0].map((_, c) => grid.map(row => char(row[c])).join(''));
    function check(r1, c1, r2, c2) {
        const a = grid[r1][c1]?.letter;
        const b = grid[r2]?.[c2]?.letter;
        if (!a || !b || a === b) return;
        let word, priority = 0;
        function scan(line, first, last, replacement) {
            const moved = line.slice(0, first) + replacement + line.slice(last + 1);
            for (const { en } of words) {
                const score = en.length + (targetSet.has(en) ? 10 : 0);
                if (score <= priority) continue;
                const start = moved.indexOf(en, Math.max(0, first - en.length + 1));
                if (start >= 0 && start <= last) {
                    word = en;
                    priority = score;
                }
            }
        }
        if (r1 === r2) {
            scan(rows[r1], c1, c2, b + a);
            scan(cols[c1], r1, r1, b);
            scan(cols[c2], r1, r1, a);
        } else {
            scan(rows[r1], c1, c1, b);
            scan(rows[r2], c1, c1, a);
            scan(cols[c1], r1, r2, b + a);
        }
        if (word) hints.push({ r1, c1, r2, c2, word, priority });
    }
    for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < cols.length; c++) {
            check(r, c, r, c + 1);
            check(r, c, r + 1, c);
        }
    }
    return hints.sort((a, b) => b.priority - a.priority);
}

export function isStuck(grid, words) {
    return findOneSwapHints(grid, words).length === 0;
}

// 비어 있는 칸에만 패턴을 심는다. 배치할 곳이 없으면 null을 반환한다.
export function trySeedWordPattern(grid, word, pool, random) {
    const rows = grid.length, cols = grid[0].length;
    if (!/^[A-Z]{3,10}$/.test(word) || word.length > Math.min(rows, cols)) return null;
    const swap = random() < 0.5;
    const horizontal = random() < 0.55;
    for (let attempt = 0; attempt < 24; attempt++) {
        const r = Math.floor(random() * (horizontal ? rows : rows - word.length + 1));
        const c = Math.floor(random() * (horizontal ? cols - word.length + 1 : cols));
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
    const grid = emptyBoard(boardSize(words));
    const { en } = words.reduce((a, b) => a.en.length <= b.en.length ? a : b);
    const hole = Math.floor(en.length / 2);
    [...en].forEach((letter, c) => { grid[c === hole ? 1 : 0][c] = tile(letter); });
    const alphabet = new Set([...pool, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
    for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < grid[0].length; c++) {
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

export function initBoard({ words, targets = [], timeLimit = 0, isShuffle = false, fillerWords = words }, random) {
    // 한 수 문제에서도 정답 글자만 보이지 않도록 같은 단어장의 글자를 함께 채운다.
    const pool = lettersOf(fillerWords);
    let grid;
    for (let retry = 0; retry < 8; retry++) {
        let candidate = emptyBoard(boardSize(words));
        let seeded = 0;
        for (const { en } of [...targets, ...words]) {
            const result = trySeedWordPattern(candidate, en, pool, random);
            if (result) {
                candidate = result;
                if (++seeded === 3) break;
            }
        }
        for (const row of candidate) {
            for (let c = 0; c < row.length; c++) row[c] ??= tile(pick(pool, random), null, isShuffle);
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

export { collectBlast } from './specials.js';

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
    for (let c = 0; c < grid[0].length; c++) {
        let write = grid.length - 1;
        for (let r = grid.length - 1; r >= 0; r--) {
            if (!next[r][c]) continue;
            const rewarded = spawnSpecial?.pos.r === r && spawnSpecial.pos.c === c;
            next[write][c] = { ...next[r][c], isNew: write !== r || rewarded, awarded: false, fall: write - r };
            if (write !== r) next[r][c] = null;
            write--;
        }
        const fall = write + 1;
        while (write >= 0) {
            const ch = refill();
            next[write--][c] = { ...tile(ch, timeLimit > 0 && random() < 0.045 ? 'time' : null), fall };
        }
    }
    return next;
}
