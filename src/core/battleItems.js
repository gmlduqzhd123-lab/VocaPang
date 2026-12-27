import { findWordMatches, isStuck } from './boardEngine.js';
import { activeTargets } from './mission.js';
import { magnetBoard } from './refill.js';
import { legalHints, cellIds } from './battleEngine.js';
import { FEVER_MS } from './scoreEngine.js';

export const POWERS = {
    ice: ['🧊', '얼음 폭탄', '3칸 교환 금지', 4000],
    cloud: ['☁️', '먹구름', '글자 일부 가리기', 3000],
    wind: ['🌪️', '회오리', '일반 타일 섞기', 0],
    slow: ['🐌', '달팽이', '충전 속도 절반', 8000],
    bolt: ['⚡', '번개', '남은 콤보 시간 절반', 0],
    shield: ['🛡️', '방패', '다음 공격 1회 막기'],
    sun: ['☀️', '햇살', '방해 효과 즉시 해제'],
    magnet: ['🧲', '자석', '목표 한 단어 모으기'],
    rainbow: ['🌈', '무지개', '무지개 별 생성'],
    fire: ['🔥', '불꽃', '피버 게이지 +50'],
};

export const offensive = id => POWERS[id].length === 4;
export const duration = (id, strength) => (POWERS[id][3] ?? 0) * (strength === 'mild' ? .5 : 1);
const pick = (list, random) => list[Math.floor(random() * list.length)];

function cellsExceptHint(p, n, random) {
    const protectedIds = cellIds(legalHints(p)[0], p.grid.length);
    const candidates = p.grid.flat().map((_, i) => i).filter(i => !protectedIds.includes(i));
    const cells = [];
    while (cells.length < n && candidates.length) {
        cells.push(...candidates.splice(Math.floor(random() * candidates.length), 1));
    }
    return cells;
}

// 섞은 뒤 미리 완성된 단어가 없고 유효한 교환이 남는 경우만 채택한다.
function gust(p, random, count) {
    const { words } = p.currentPack;
    const n = p.grid.length;
    const ids = p.grid.flat().flatMap((t, i) => t.special ? [] : [i]);
    for (let k = 0; k < 12 && ids.length > 1; k++) {
        const copy = p.grid.map(row => row.slice());
        let changed = false;
        for (let i = 0; i < count; i++) {
            const a = pick(ids, random), b = pick(ids, random);
            const r = Math.floor(a / n), y = Math.floor(b / n);
            const x = a % n, z = b % n;
            if (copy[r][x].letter === copy[y][z].letter) continue;
            [copy[r][x], copy[y][z]] = [copy[y][z], copy[r][x]];
            changed = true;
        }
        if (changed && !findWordMatches(copy, words).length && !isStuck(copy, words)) return copy;
    }
    return null;
}

export function unavailable(p, other, id, strength) {
    if (!Object.hasOwn(POWERS, id)) return '없는 아이템';
    if (p.energy < 100) return '에너지를 채워요';
    if (offensive(id)) {
        if (strength === 'off') return '공격 끔';
        if (other.immuneMs) return '상대 보호 중';
        if (id === 'bolt' && !other.combo) return '상대 콤보 없음';
    }
    if (id === 'shield' && (p.shield || strength === 'off')) return '방어 중';
    if (id === 'sun' && !p.effect) return '방해 없음';
    if (id === 'fire' && p.isFever) return '피버 진행 중';
    return '';
}

export function usePower(p, other, id, strength, random) {
    if (unavailable(p, other, id, strength)) return null;
    const player = { ...p, energy: 0 };
    const opponent = { ...other };
    if (offensive(id)) {
        opponent.immuneMs = strength === 'mild' ? 12000 : 8000;
        if (other.shield) {
            opponent.shield = false;
            return { player, opponent, defended: true };
        }
        if (id === 'wind') {
            opponent.grid = gust(other, random, strength === 'mild' ? 2 : 5);
            if (!opponent.grid) return null;
        } else if (id === 'bolt') {
            opponent.comboRemainMs *= strength === 'mild' ? .75 : .5;
        } else {
            const cells = id === 'slow' ? [] : cellsExceptHint(other, id === 'ice' ? 3 : 5, random);
            opponent.effect = { id, cells, ms: duration(id, strength) };
        }
    } else if (id === 'shield') player.shield = true;
    else if (id === 'sun') player.effect = null;
    else if (id === 'magnet') {
        player.grid = magnetBoard(p.grid, p.currentPack.words, activeTargets(p), random);
        if (!player.grid) return null;
        if (!legalHints(player).length) player.effect = null;
    } else if (id === 'rainbow') {
        const empty = p.grid.flat().flatMap((t, i) => t.special ? [] : [i]);
        if (!empty.length) return null;
        const idx = pick(empty, random), n = p.grid.length;
        player.grid = p.grid.map((row, r) => row.map((t, c) =>
            r * n + c === idx ? { ...t, special: 'rainbow' } : t));
    } else if (id === 'fire') {
        player.feverGauge = Math.min(100, p.feverGauge + 50);
        if (player.feverGauge === 100) Object.assign(player, { isFever: true, feverRemainMs: FEVER_MS });
    }
    return { player, opponent, defended: false };
}

export function choosePower(p, other, strength, random) {
    if (p.energy < 100) return null;
    if (p.effect) return 'sun';
    const available = Object.keys(POWERS).filter(id => !unavailable(p, other, id, strength));
    const attacks = available.filter(offensive);
    return pick(attacks.length && random() < .78 ? attacks : available, random);
}
