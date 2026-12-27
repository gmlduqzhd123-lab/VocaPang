export const ITEMS = {
    bomb: { icon: '💣', name: '젤리 폭탄' },
    rocket: { icon: '🚀', name: '로켓' },
    rainbow: { icon: '🌈', name: '무지개 별' },
    cross: { icon: '⚡', name: '슈퍼 번개' },
    time: { icon: '⏰', name: '황금 시계' },
};

export function swapPower(grid, from, to) {
    const a = grid[from.r][from.c];
    const b = grid[to.r][to.c];
    const isPower = t => t.special && t.special !== 'time';
    if (a.special !== 'rainbow' && b.special !== 'rainbow' && !(isPower(a) && isPower(b))) return null;
    return { from, to, dir: from.r === to.r ? 'H' : 'V' };
}

// 한 칸의 효과는 한 번만 발동한다. 폭발 범위에 닿은 다른 아이템은 대기열에서 처리한다.
export function collectBlast(grid, matches, power = null) {
    const rows = grid.length, cols = grid[0].length;
    const key = ({ r, c }) => r * cols + c;
    const cells = new Map();
    const processed = new Set();
    const queue = [];
    const effects = [];
    let clocks = 0;
    let combo = '';
    function add(r, c, dir) {
        const t = grid[r]?.[c];
        if (!t || cells.has(r * cols + c)) return;
        cells.set(r * cols + c, { r, c });
        if (t.special) queue.push({ r, c, dir });
    }
    const area = ({ r, c }, radius) => {
        for (let y = r - radius; y <= r + radius; y++) {
            for (let x = c - radius; x <= c + radius; x++) add(y, x);
        }
    };
    function line({ r, c }, dir, width = 0) {
        for (let d = -width; d <= width; d++) {
            if (dir !== 'V') for (let x = 0; x < cols; x++) add(r + d, x, 'H');
            if (dir !== 'H') for (let y = 0; y < rows; y++) add(y, c + d, 'V');
        }
    }
    function activate(type, pos, dir) {
        const { r, c } = pos;
        effects.push({ r, c, type, dir });
        if (type === 'bomb') area(pos, 1);
        if (type === 'rocket' || type === 'bolt') line(pos, dir);
        if (type === 'cross') line(pos);
        if (type === 'time') clocks++;
        if (type === 'rainbow') clearLetter(grid[r][c].letter);
    }
    function clearLetter(letter, transform) {
        grid.forEach((row, r) => row.forEach((tile, c) => {
            if (tile.letter !== letter) return;
            add(r, c);
            if (transform) activate(transform, { r, c }, 'H');
        }));
    }

    if (power) {
        const { from, to, dir } = power;
        // 전달받은 보드는 이미 두 글자가 교환된 상태다.
        const a = grid[from.r][from.c];
        const b = grid[to.r][to.c];
        const types = [a.special, b.special];
        let effect;
        add(from.r, from.c);
        add(to.r, to.c);
        processed.add(key(from));
        processed.add(key(to));
        if (types.every(t => t === 'rainbow')) {
            combo = '무지개 대폭발';
            effect = 'clear';
            area(to, Math.max(rows, cols));
        } else if (types.includes('rainbow')) {
            const other = a.special === 'rainbow' ? b : a;
            const transform = other.special === 'time' ? null : other.special;
            combo = '무지개 ' + other.letter;
            effect = 'rainbow';
            if (other.special === 'time') clocks++;
            clearLetter(other.letter, transform);
        } else if (types.every(t => t === 'bomb')) {
            combo = '왕폭탄';
            effect = 'big-bomb';
            area(to, 2);
        } else {
            const triple = types.includes('bomb');
            combo = triple ? '트리플 십자팡' : '십자팡';
            effect = triple ? 'triple' : 'cross';
            line(to, undefined, triple ? 1 : 0);
        }
        effects.push({ ...to, type: effect, dir });
    }
    for (const match of matches) {
        for (const { r, c } of match.cells) add(r, c, match.dir === 'H' ? 'V' : 'H');
    }
    for (const pos of queue) {
        if (processed.has(key(pos))) continue;
        processed.add(key(pos));
        activate(grid[pos.r][pos.c].special, pos, pos.dir ?? (pos.r % 2 ? 'H' : 'V'));
    }
    return {
        cells: [...cells.values()], hasSpecial: effects.some(e => e.type !== 'time'),
        timeBonus: clocks * 4, effects, combo,
    };
}
