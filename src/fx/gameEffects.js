import { $ } from '../ui/dom.js';
import { comboPraise } from '../core/scoreEngine.js';
import { spawnBurst } from './particleCanvas.js';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const tileAt = ({ r, c }) => document.querySelector(`#game-board [data-r="${r}"][data-c="${c}"]`);

export function slidePair(a, b) {
    if (reduced()) return;
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const dx = rb.left - ra.left;
    const dy = rb.top - ra.top;
    for (const [el, sign] of [[a, 1], [b, -1]]) {
        el.style.zIndex = '20';
        el.animate([
            { transform: 'scale(.96)' },
            { transform: `translate(${sign * dx / 2}px, ${sign * dy / 2}px) scale(${dx ? '1.2, .87' : '.87, 1.2'})` },
            { transform: `translate(${sign * dx}px, ${sign * dy}px) scale(1)` },
        ], { duration: 135, easing: 'ease-in-out', fill: 'forwards' });
    }
}

function center(el, root) {
    const rect = el.getBoundingClientRect();
    return { x: rect.left - root.left + rect.width / 2, y: rect.top - root.top + rect.height / 2 };
}

function animateMark(text, start, frames, duration, kind) {
    if (reduced()) return;
    const mark = document.createElement('span');
    mark.className = 'game-effect ' + kind;
    mark.textContent = text;
    mark.setAttribute('aria-hidden', 'true');
    mark.style.left = start.x + 'px';
    mark.style.top = start.y + 'px';
    $('fx-overlay').appendChild(mark);
    const animation = mark.animate(frames, { duration, easing: 'ease-out', fill: 'both' });
    animation.onfinish = () => mark.remove();
}

export function flyToCard(match, index) {
    if (reduced()) return;
    const root = $('app-shell').getBoundingClientRect();
    const from = center(tileAt(match.cells[Math.floor(match.cells.length / 2)]), root);
    const to = center($('ui-target-cards').children[index], root);
    const dx = to.x - from.x, dy = to.y - from.y;
    animateMark(match.wordObj.emoji, from, [
        { transform: 'scale(.4)' },
        { transform: `translate(${dx * .4}px, ${dy * .4 - 34}px) scale(1.35) rotate(-12deg)` },
        { transform: `translate(${dx}px, ${dy}px) scale(.78)` },
    ], 400, 'flying-sticker');
}

export function playBlast(matches, round, combo, level) {
    const { blast, gainedScore, timeBonus } = round;
    const root = $('app-shell').getBoundingClientRect();
    const order = new Map();
    for (const match of matches) match.cells.forEach((cell, i) => order.set(tileAt(cell), i));
    const anchor = matches[0]?.cells ?? [blast.effects.at(-1)];
    const mid = tileAt(anchor[Math.floor(anchor.length / 2)]);
    const board = $('board-wrapper').getBoundingClientRect();
    const midRect = mid.getBoundingClientRect();
    const label = $('pang-banner');
    const praise = blast.combo || (level > 1 ? level + ' CHAIN!' : comboPraise(combo));
    label.dataset.ribbon = String(combo >= 5);
    const emblem = combo >= 10 ? '🌟 ' : combo >= 7 ? '👑 ' : '';
    label.textContent = emblem + praise + '  +' + gainedScore + (timeBonus ? '  +' + timeBonus + '초' : '');
    label.dataset.tier = combo >= 7 || blast.combo ? 'gold' : level >= 2 || combo >= 3 ? 'pink' : 'blue';
    label.style.left = Math.max(33, Math.min(67, 100 * (midRect.x + midRect.width / 2 - board.x) / board.width)) + '%';
    const y = (midRect.y + midRect.height / 2 - board.y) / board.height;
    label.style.top = (y < .27 ? y + .18 : y - .17) * 100 + '%';
    label.className = 'pang-banner-anim';

    for (const cell of blast.cells) {
        const tile = tileAt(cell);
        const pos = center(tile, root);
        tile.style.setProperty('--beat', (order.get(tile) ?? 0) * 16 + 'ms');
        tile.classList.add('tile-matching');
        spawnBurst(pos.x, pos.y, blast.cells.length > 12 ? 4 : 8, combo);
    }
    if (reduced()) return;
    for (const { type, r, c, dir } of blast.effects) {
        const pos = center(tileAt({ r, c }), root);
        const size = type === 'clear' ? board.width * 1.35 : midRect.width * (type === 'big-bomb' ? 4.8 : 2.9);
        const ray = (vertical, start = pos) => {
            const origin = vertical ? { x: start.x, y: board.y - root.y + board.height / 2 }
                : { x: board.x - root.x + board.width / 2, y: start.y };
            const scale = vertical ? 'scaleY' : 'scaleX';
            animateMark('', origin, [
                { transform: scale + '(.05)' },
                { transform: scale + '(' + board.width / 10 + ')', opacity: 1, offset: .45 },
                { transform: scale + '(' + board.width / 10 + ')', opacity: 0 },
            ], 300, 'ray');
        };
        if (type === 'triple') {
            for (const offset of [-1, 0, 1]) {
                const rowTile = tileAt({ r: r + offset, c });
                const colTile = tileAt({ r, c: c + offset });
                if (rowTile) ray(false, center(rowTile, root));
                if (colTile) ray(true, center(colTile, root));
            }
        }
        if (type === 'rocket' || type === 'cross') {
            if (type !== 'rocket' || dir === 'V') ray(true);
            if (type !== 'rocket' || dir === 'H') ray(false);
        }
        if (['bomb', 'big-bomb', 'rainbow', 'clear'].includes(type)) {
            animateMark('', pos, [
                { transform: 'scale(.1)', opacity: 1 },
                { transform: 'scale(' + size / 24 + ')', opacity: 0 },
            ], 350, 'blast-ring');
        }
    }
    if (combo >= 5 || blast.combo) {
        for (const x of [.16, .84]) spawnBurst(board.left - root.left + x * board.width,
            board.top - root.top + .4 * board.height, combo >= 10 ? 30 : 14, combo);
    }
}

export function clearEffects() {
    $('fx-overlay').replaceChildren();
    $('pang-banner').className = 'hidden';
}
