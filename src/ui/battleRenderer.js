import { $, escapeText } from './dom.js';
import { letterClass } from './renderer.js';
import { MODES, RIVALS, cellIds, damage } from '../core/battleEngine.js';
import { POWERS } from '../core/battleItems.js';
import { ITEMS } from '../core/specials.js';
import { portrait } from './friends.js';
import { sound } from '../audio/soundEngine.js';
import { spawnBurst } from '../fx/particleCanvas.js';

export const seconds = ms => Math.ceil(ms / 1000);
const setText = (id, value) => {
    if ($(id).textContent !== value) $(id).textContent = value;
};

export function duelSpeech(text, mood = 'happy') {
    setText('duel-speech', text);
    $('ai-face').dataset.mood = mood;
    const index = Number($('ai-face').dataset.avatar);
    $('ai-face').innerHTML = portrait(index, 'duelRival', mood);
}

export function startView(m, prize) {
    $('arena-game').hidden = false;
    $('duel-result').hidden = true;
    $('duel-summary').replaceChildren();
    $('ai-face').dataset.avatar = m.rival;
    $('my-face').innerHTML = portrait(0, 'duelStudent', 'happy', prize);
    $('my-name').textContent = m.mode === 'team' ? '우리 반' : '나';
    $('ai-name').textContent = RIVALS[m.rival].name;
    $('arena-game').classList.toggle('training', !!m.practice);
    $('duel-mode').textContent = m.practice ? '약한 단어 연습' : MODES[m.mode][1];
    $('duel-float').textContent = '';
    $('my-board').setAttribute('aria-busy', 'false');
    for (const el of document.querySelectorAll('.match-board')) el.classList.remove('fever-active');
    duelSpeech(RIVALS[m.rival].hello, 'wave');
    soundLabel();
}

export function soundLabel() {
    $('duel-sound').textContent = { normal: '🔊 표준', slow: '🐢 느리게', mute: '🔇 음소거' }[sound.mode];
}

function stat(p, attack) {
    const flags = [];
    if (p.shield) flags.push('🛡️');
    if (p.effect) flags.push(POWERS[p.effect.id][0] + seconds(p.effect.ms) + '초');
    else if (p.immuneMs) flags.push('보호 ' + seconds(p.immuneMs) + '초');
    else if (p.isFever) flags.push('🔥 ×2 ' + seconds(p.feverRemainMs) + '초');
    else flags.push(p.combo ? p.combo + '콤보' : '🔥 ' + p.feverGauge + '%');
    if (attack) flags.push('⚡' + p.energy);
    return flags.join(' ');
}

export function updateMeters(m) {
    const [a, b] = m.points;
    const team = m.mode === 'team';
    const round = m.problem;
    const label = m.sudden ? '결승' : round ? (m.turn + 1) + '/' + m.questions.length : seconds(m.left) + '초';
    setText('duel-time', label);
    $('duel-time').classList.toggle('urgent', !round && m.left <= 10000);
    setText('my-points', team ? '♥ ' + (m.maxHealth - b) : (m.mode === 'speed' ? '★ ' : '') + a.toLocaleString());
    setText('ai-points', team ? '♥ ' + (m.maxHealth - a) : (m.mode === 'speed' ? '★ ' : '') + b.toLocaleString());
    const attack = m.mode === 'attack';
    setText('my-stat', round ? team ? '받은 피해 ' + b : m.sudden ? '마지막 한 수' : '직접 ' + m.found[0].length + '단어' : stat(m.sides[0], attack));
    setText('ai-stat', round ? team ? '받은 피해 ' + a : m.sudden ? '마지막 한 수' : 'AI 완성 ' + m.found[1].length + '단어' : stat(m.sides[1], attack));
    const fraction = round ? m.aiLeft / m.aiTotal : a + b ? a / (a + b) : .5;
    $('duel-bar').style.width = Math.max(0, Math.min(100, fraction * 100)) + '%';
    if (round) {
        const ready = m.stage === 'hearing' ? '🔊 먼저 들어 보세요' : m.stage === 'answer'
            ? '🔊 ' + round.word.en + ' · ' + round.word.ko
            : m.practice ? '시간 제한 없이 연습해요'
            : (team ? (m.turn + 1) + '번 친구 · ' : '') + 'AI 교환까지 ' + seconds(m.aiLeft) + '초';
        setText('duel-hand', ready);
    } else {
        const diff = Math.abs(a - b).toLocaleString();
        const lead = a === b ? '동점!' : a > b ? diff + '점 앞서요!' : diff + '점 더 힘내요!';
        const mine = m.sides[0];
        setText('duel-hand', lead + ' · ' + (mine.isFever ? '🔥 피버 ×2' : '🔥 ' + mine.feverGauge + '%'));
        m.sides.forEach((p, i) => $(i ? 'ai-board' : 'my-board').parentElement.classList.toggle('fever-active', p.isFever));
    }
}

function tileMarkup(tile, i, effect, human) {
    const covered = effect?.cells.includes(i);
    const hidden = covered && effect.id === 'cloud';
    const frozen = covered && effect.id === 'ice';
    const special = ITEMS[tile.special];
    const sign = hidden ? '☁️' : tile.letter;
    const badge = hidden ? '' : frozen ? '🧊' : special?.icon ?? '';
    const tag = human ? 'button' : 'span';
    return `<${tag} class="alpha-tile ${hidden ? 'cloudy' : letterClass(tile.letter)} ${frozen ? 'frozen' : ''}"
        data-pos="${i}" ${human ? 'type="button"' : ''} aria-label="${sign} ${frozen ? '얼음' : special?.name ?? ''}">
        ${sign}${badge ? '<small>' + badge + '</small>' : ''}</${tag}>`;
}

export function paintBoard(m, side, frame) {
    const board = $(side ? 'ai-board' : 'my-board');
    const focus = board.contains(document.activeElement) ? document.activeElement.dataset.pos : null;
    const player = m.sides?.[side];
    if (!side) board.setAttribute('aria-busy', String(!!frame));
    const grid = frame?.grid ?? m.answer?.grid ?? m.problem?.grid ?? player.grid;
    const n = grid.length;
    const effect = m.problem || frame ? null : player.effect;
    board.style.setProperty('--side', n);
    board.innerHTML = grid.flat().map((tile, i) => tileMarkup(tile, i, effect, !side)).join('');
    if (focus != null) board.children[focus]?.focus({ preventScroll: true });
    const cells = frame?.cells ?? m.answer?.cells ?? [];
    for (const { r, c } of cells) board.children[r * n + c].classList.add(frame ? 'pop-cell' : 'solved-cell');
    if (frame && !side) {
        const extra = frame.combo || ITEMS[frame.special]?.name || '';
        const label = $('duel-float');
        label.textContent = [frame.word, extra, '+' + frame.points].filter(Boolean).join(' ');
        label.classList.remove('popping');
        void label.offsetWidth;
        label.classList.add('popping');
    }
    if (cells.length && (!side || board.offsetWidth)) {
        const rect = board.children[cells[0].r * n + cells[0].c].getBoundingClientRect();
        const origin = $('app-shell').getBoundingClientRect();
        spawnBurst(rect.left - origin.left + rect.width / 2, rect.top - origin.top + rect.height / 2, 14, player?.combo);
    }
}

export function highlightMove(move, side = 0) {
    const board = $(side ? 'ai-board' : 'my-board');
    board.querySelectorAll('.tile-hint,.tile-selected').forEach(el => el.classList.remove('tile-hint', 'tile-selected'));
    if (move) for (const i of cellIds(move, Math.sqrt(board.childElementCount))) board.children[i].classList.add('tile-hint');
}

function objectiveCard(w, mode, i, done) {
    const clue = w.ko.trim().toUpperCase() === w.en ? w.en.length + '글자' : w.ko;
    const listen = mode === 'listen' && !done;
    const quiz = mode === 'quiz' && !done;
    const text = listen ? (i + 1) + '번 듣기' : quiz ? w.en[0] + ' ' + '_ '.repeat(w.en.length - 1).trim() : w.en;
    const meaning = listen ? w.en.length + '글자' : quiz ? clue : w.ko;
    return `<button type="button" data-clue="${i}" class="${done ? 'achieved' : ''}" style="--len:${w.en.length}">
        <span>${done ? '✓' : listen ? '🔊' : escapeText(w.emoji)}</span>
        <strong class="${quiz ? 'blank-word' : ''}">${text}</strong><small>${escapeText(meaning)}</small></button>`;
}

export function paintGuide(m) {
    const player = m.sides?.[0];
    const problem = m.problem;
    const targets = problem ? [problem.word] : player.targets;
    $('arena-game').classList.toggle('one-word', !!problem);
    const fallback = m.study === 'listen' && (m.voiceFail || sound.mode === 'mute');
    const mode = fallback ? 'quiz' : m.study;
    const heading = m.sudden ? '동점! 마지막 한 단어' : problem ? (m.mode === 'team'
        ? '우리 반 차례 · 공격력 ' + damage(problem.word) : '한 번에 완성해요!') : '🎯 목표 단어';
    $('duel-objective').innerHTML = `<h4>${heading}</h4><div>${targets.map((w, i) =>
        objectiveCard(w, mode, i, problem ? !!m.answer : player.doneTargets.includes(w.en))).join('')}</div>`;
    const answered = m.stage === 'answer';
    $('duel-hint').hidden = answered;
    $('duel-hint').disabled = m.stage !== 'play' || (m.mode === 'team' && m.helped);
    $('duel-hint').textContent = m.mode === 'team' ? (m.helped ? '도움 사용함' : '🙋 친구 도움') : '💡 힌트';
    $('duel-shuffle').hidden = !!problem;
    $('duel-item').hidden = !!problem || (m.mode !== 'attack' && !player.magnets);
    if (!problem) {
        $('duel-item').textContent = m.mode === 'attack' ? '⚡ 아이템 ' + player.energy + '%' : '🧲 자석 ' + player.magnets;
        $('duel-item').classList.toggle('charged', player.energy >= 100 || m.mode !== 'attack');
    }
    $('duel-next').hidden = !answered;
    $('duel-next').textContent = m.last ? '결과 보기' : m.mode === 'team' ? '다음 친구 차례 ›' : '다음 문제 ›';
    updateMeters(m);
}
