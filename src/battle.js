import { state } from './state.js';
import { sound } from './audio/soundEngine.js';
import { slidePair } from './fx/gameEffects.js';
import { clearParticles, spawnBurst } from './fx/particleCanvas.js';
import { recordProgress, saveProgress } from './data/progress.js';
import { finishLeague, loadLeague, saveLeague } from './data/battleStore.js';
import {
    RIVALS, cellIds, chooseMove, moveDelay, startPair, exchange, elapse, legalHints, rescue,
    questionList, challenge, solve, damage, settleQuestion, reviewWords, blocked,
} from './core/battleEngine.js';
import { choosePower, usePower, POWERS, offensive } from './core/battleItems.js';
import { activeTargets } from './core/mission.js';
import { magnetBoard } from './core/refill.js';
import { $ } from './ui/dom.js';
import { showScreen, showToast, stopReadAllTTS } from './ui/renderer.js';
import { closeAllModals } from './ui/modals.js';
import { showLobby, showLeague, showItemMenu, showDuelPause, showResult } from './ui/battleDialogs.js';
import { startView, paintGuide, paintBoard, updateMeters, highlightMove, soundLabel, duelSpeech } from './ui/battleRenderer.js';

const config = { mode: 'score', rival: 1, turns: 20, strength: 'normal' };
const league = loadLeague();
let match = null;
let timer;
let lastTick;
let swipe;
let suppressClick = 0;

function lobby() {
    showLobby(config, league);
}

function dispose() {
    clearInterval(timer);
    swipe = null;
    match = null;
    sound.stopSpeech();
    clearParticles();
    closeAllModals();
    $('modal-duel').firstElementChild.replaceChildren();
    for (const id of ['my-board', 'ai-board', 'duel-summary']) $(id).replaceChildren();
}

export function leaveArena() {
    dispose();
    showScreen('home');
    $('btn-duel').focus({ preventScroll: true });
}

function nextDelay(m) {
    const length = m.problem ? m.problem.word.en.length : m.sides[1].grid.length;
    m.aiTotal = moveDelay(m.rival, Math.random, length);
    m.aiLeft = m.aiTotal;
    m.planned = null;
}

function start(practice = null) {
    dispose();
    stopReadAllTTS();
    const pack = state.currentPack;
    $('screen-arena').scrollTop = 0;
    const m = {
        ...config, pack, study: state.mode, practice, stage: 'play', paused: false,
        selected: null, left: (state.timeLimit || 90) * 1000, points: [0, 0],
        found: [[], []], newWords: 0, saved: true, turn: 0, winner: null,
        frames: [null, null], last: false, sudden: false, voiceFail: false,
    };
    match = m;
    if (practice) m.mode = 'speed';
    showScreen('arena');
    startView(m, RIVALS[league.outfit]?.prize);
    if (m.mode === 'speed' || m.mode === 'team') {
        m.questions = practice || questionList(pack.words, m.mode === 'team' ? m.turns : 5, Math.random);
        m.maxHealth = m.questions.reduce((sum, w) => sum + damage(w), 0);
        ask(m);
    } else {
        m.sides = startPair(pack, Math.random);
        nextDelay(m);
        paintBoard(m, 0);
        paintBoard(m, 1);
        paintGuide(m);
    }
    sound.playEvent('treasure');
    lastTick = performance.now();
    timer = setInterval(tick, 80);
    $('my-board').firstElementChild?.focus({ preventScroll: true });
}

function announce(m, text, mood = 'happy') {
    m.speechMs = 2500;
    duelSpeech(text, mood);
}

function readQuestion(m) {
    const question = m.problem;
    m.stage = 'hearing';
    paintGuide(m);
    sound.speakWord(question.word.en, spoken => {
        if (match !== m || m.paused || m.stage !== 'hearing' || m.problem !== question) return;
        if (!spoken) {
            m.voiceFail = true;
            announce(m, '발음 대신 첫 글자 힌트를 볼게요.');
        }
        m.stage = 'play';
        lastTick = performance.now();
        paintGuide(m);
    });
}

function ask(m) {
    const word = m.questions[m.turn];
    m.problem = challenge(word, Math.random, m.pack.words);
    m.selected = null;
    m.answer = null;
    m.helped = false;
    m.stage = 'play';
    m.frames = [null, null];
    m.voiceFail = false;
    nextDelay(m);
    sound.stopSpeech();
    paintBoard(m, 0);
    $('ai-board').replaceChildren();
    announce(m, m.sudden ? '동점이에요! 먼저 한 단어를 완성하면 승리!' :
        m.mode === 'team' ? (m.turn + 1) + '번 친구 차례! 친구 도움을 한 번 쓸 수 있어요.' :
        m.practice ? '천천히 한 번에 맞혀 보세요!' : '옆 글자를 바꿔 한 번에 완성해요!', 'wave');
    if (m.study === 'listen') readQuestion(m);
    else paintGuide(m);
    lastTick = performance.now();
    $('my-board').firstElementChild?.focus({ preventScroll: true });
}

function suddenDeath(m) {
    m.sudden = true;
    m.questions = questionList(m.pack.words, 1, Math.random);
    m.turn = 0;
    ask(m);
}

// 대결 기록과 도감은 별개다. 직접 교환으로 얻은 단어만 도감에 저장한다.
function collect(m, side, direct) {
    if (!direct.length) return;
    m.found[side] = [...new Set([...m.found[side], ...direct])];
    if (side) return;
    const p = m.sides?.[0];
    m.newWords += [...new Set(direct)].filter(en => !state.progress.words[en]).length;
    const { progress } = recordProgress(state.progress, direct, m.pack, p?.combo ?? 0, !!p?.isFever);
    state.progress = progress;
    state.progressSaved = saveProgress(progress);
    m.saved &&= state.progressSaved;
}

function answer(m, move, human) {
    const solved = solve(m.problem, move);
    if (!solved) {
        sound.playReject();
        announce(m, '한 번에 목표 단어를 만들어 봐요!');
        return;
    }
    m.stage = 'answer';
    m.answer = solved;
    const word = m.problem.word;
    collect(m, human ? 0 : 1, [word.en]);
    const outcome = settleQuestion(m, human);
    if (!m.sudden) m.points = outcome.points;
    m.winner = m.practice ? null : outcome.winner;
    m.last = m.sudden || (m.turn + 1 === m.questions.length && (m.practice || m.winner !== null));
    paintBoard(m, 0);
    paintGuide(m);
    announce(m, human ? '정답! 정말 빠르다!' : RIVALS[m.rival].name + '의 한 수! 같이 읽어 봐요.', human ? 'clap' : 'jump');
    if (human) sound.playPang(1);
    else sound.playEvent('land');
    sound.speakWord(word.en);
    $('duel-next').focus({ preventScroll: true });
}

function advance(m) {
    if (m.stage !== 'answer') return;
    if (m.last) return finish(m);
    if (m.turn + 1 === m.questions.length) return suddenDeath(m);
    m.turn++;
    ask(m);
}

function finish(m, early = false) {
    if (m.stage === 'done') return;
    if (!early && !m.problem) {
        if (m.points[0] === m.points[1]) return suddenDeath(m);
        m.winner = Number(m.points[0] < m.points[1]);
    }
    if (early && !m.last) m.winner = null;
    m.stage = 'done';
    m.paused = false;
    clearInterval(timer);
    sound.stopSpeech();
    closeAllModals();
    const firstWin = m.winner === 0 && !league.wins[m.rival];
    if (m.winner !== null) {
        Object.assign(league, finishLeague(league, {
            mode: m.mode, rival: m.rival, won: !m.winner, mine: m.points[0], theirs: m.points[1],
            date: Date.now(), words: m.found[0].length,
        }));
        m.saved = saveLeague(league) && m.saved;
    }
    m.missed = reviewWords(m.pack, ...m.found);
    $('modal-duel').firstElementChild.replaceChildren();
    $('arena-game').hidden = true;
    $('duel-result').hidden = false;
    $('duel-summary').innerHTML = showResult(m, league, m.missed, m.saved, firstWin);
    $('screen-arena').scrollTop = 0;
    $('duel-summary').querySelector('button').focus({ preventScroll: true });
    if (m.winner === 0) {
        sound.playGameOver();
        for (const x of [.2, .8]) spawnBurst($('app-shell').clientWidth * x, 105, 25, 7);
    } else sound.playEvent('treasure');
}

function power(m, side, id) {
    const result = usePower(m.sides[side], m.sides[1 - side], id, m.strength, Math.random);
    if (!result) {
        if (!side) announce(m, '지금은 쓸 수 없어요. 에너지는 그대로예요.');
        return;
    }
    const { player, opponent, defended } = result;
    m.sides[side] = player;
    m.sides[1 - side] = opponent;
    const target = offensive(id) ? 1 - side : side;
    if (target === 1) m.planned = null;
    else m.selected = null;
    if (!m.frames[target]) paintBoard(m, target);
    if (id === 'magnet' && !side) hint(m);
    const [icon, label] = POWERS[id];
    announce(m, defended ? '🛡️ 방패로 ' + label + ' 방어!' :
        (side ? RIVALS[m.rival].name : '나') + ' · ' + icon + ' ' + label + '!', defended ? 'shock' : 'star');
    sound.playEvent(defended ? 'land' : 'blast');
    paintGuide(m);
}

function nextFrame(m, side) {
    const queue = m.frames[side];
    const frame = queue.rounds.shift();
    if (!frame) {
        m.frames[side] = null;
        paintBoard(m, side);
        return;
    }
    queue.ms = 285;
    paintBoard(m, side, frame);
    if (!side) sound.playPang(++queue.chain);
}

function movePlayer(m, side, move) {
    const player = m.sides[side];
    const oldLead = m.points[0] - m.points[1];
    const result = exchange(player, move, Math.random, !side && state.allowFreeMove);
    if (!result) {
        if (!side) {
            sound.playReject();
            announce(m, blocked(player, move) ? '얼음이 녹을 때까지 다른 칸을 골라요.' : '단어가 완성되는 두 칸을 골라요.');
        }
        return;
    }
    const { player: next, direct, rounds } = result;
    m.sides[side] = next;
    m.points[side] = next.score;
    collect(m, side, direct);
    sound.playSwap();
    const board = $(side ? 'ai-board' : 'my-board');
    if (!side) board.setAttribute('aria-busy', 'true');
    const [a, b] = cellIds(move, player.grid.length);
    highlightMove(null, side);
    slidePair(board.children[a], board.children[b]);
    m.frames[side] = { rounds, chain: 0, ms: 135 };
    if (rounds.length) {
        if (!side && direct.length) sound.speakWord(direct[0]);
        const lead = m.points[0] - m.points[1];
        const gain = '+' + (next.score - player.score).toLocaleString() + '점';
        if (!player.isFever && next.isFever) {
            announce(m, (side ? RIVALS[m.rival].name : '나') + '의 피버! 10초 동안 두 배!', 'star');
            sound.playEvent('fever');
        } else if (lead > 0 && oldLead < 0) announce(m, '앗, 역전이야! 아직 끝나지 않았어!', 'shock');
        else if (lead > 1000 && !side) announce(m, '와! 정말 잘한다. 나도 힘내야지!', 'sweat');
        else if (next.combo >= 5) announce(m, (side ? '내가 벌써 ' : '우와! 벌써 ') + next.combo + '콤보!', 'star');
        else announce(m, (side ? RIVALS[m.rival].name : '나') + ' ' + gain +
            (rounds.length > 1 ? ' · ' + rounds.length + '연쇄!' : ''), side ? 'jump' : 'clap');
    }
    paintGuide(m);
}

function rivalTurn(m) {
    const rival = m.sides[1];
    const move = m.planned ?? chooseMove(rival, m.rival, Math.random);
    if (move) movePlayer(m, 1, move);
    else {
        m.sides[1] = rescue(rival, Math.random, true);
        paintBoard(m, 1);
    }
    if (m.mode === 'attack') {
        const item = choosePower(m.sides[1], m.sides[0], m.strength, Math.random);
        if (item) power(m, 1, item);
    }
    nextDelay(m);
}

// 한 시계로 양쪽을 진행하고, 정지 중 흐른 시간은 다시 시작할 때 제외한다.
function tick() {
    const m = match;
    const now = performance.now();
    const ms = Math.max(0, now - lastTick);
    lastTick = now;
    if (!m || m.paused || m.stage !== 'play') return;
    if (!m.practice) m.aiLeft -= ms;
    if (m.problem) {
        if (!m.practice && m.aiLeft <= 0) answer(m, m.problem.hints[Math.floor(Math.random() * m.problem.hints.length)], false);
        else updateMeters(m);
        return;
    }
    m.left = Math.max(0, m.left - ms);
    for (const side of [0, 1]) {
        const p = m.sides[side];
        m.sides[side] = elapse(p, ms);
        if (p.effect && !m.sides[side].effect) {
            m.planned = null;
            m.selected = null;
            if (!m.frames[side]) paintBoard(m, side);
        }
        const queue = m.frames[side];
        if (queue && (queue.ms -= ms) <= 0) nextFrame(m, side);
    }
    if (!m.left) return finish(m);
    if (!m.frames[1]) {
        if (m.aiLeft <= 0) rivalTurn(m);
        else if (m.aiLeft < 550 && !m.planned) {
            m.planned = chooseMove(m.sides[1], m.rival, Math.random);
            if (m.planned) highlightMove(m.planned, 1);
        }
    }
    if (m.speechMs > 0 && (m.speechMs -= ms) <= 0) {
        duelSpeech(m.points[0] > m.points[1] ? '따라잡을 거야!' : '다음 단어를 찾아보자!');
    }
    updateMeters(m);
}

function canMove(m) {
    return m && m.stage === 'play' && !m.paused && !m.frames[0];
}

function attempt(m, a, b) {
    if (!canMove(m)) return;
    const n = m.problem?.grid.length ?? m.sides[0].grid.length;
    const r1 = Math.floor(a / n), c1 = a % n;
    const r2 = Math.floor(b / n), c2 = b % n;
    if (b < 0 || b >= n * n || Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
    const problem = m.problem;
    const startGrid = m.sides?.[0].grid;
    const move = { r1, c1, r2, c2 };
    m.selected = null;
    highlightMove(null);
    tick();
    if (!canMove(m) || problem !== m.problem || startGrid !== m.sides?.[0].grid) return;
    if (m.problem) answer(m, move, true);
    else movePlayer(m, 0, move);
}

function selectCell(m, pos) {
    if (!canMove(m)) return;
    const first = m.selected;
    const n = Math.sqrt($('my-board').childElementCount);
    if (first !== null && (Math.abs(first - pos) === n ||
        (Math.floor(first / n) === Math.floor(pos / n) && Math.abs(first - pos) === 1))) {
        attempt(m, first, pos);
        return;
    }
    highlightMove(null);
    m.selected = first === pos ? null : pos;
    if (m.selected !== null) $('my-board').children[pos].classList.add('tile-selected');
    sound.playSelect();
}

function hint(m) {
    if (!canMove(m)) return;
    if (m.mode === 'team' && m.helped) return;
    m.selected = null;
    const move = m.problem ? m.problem.hints[0] : legalHints(m.sides[0])[0];
    highlightMove(move);
    if (m.mode === 'team') {
        m.helped = true;
        m.aiLeft += 3000;
        m.aiTotal += 3000;
        announce(m, '친구와 함께 찾아요! 3초 추가!');
        paintGuide(m);
    }
    sound.playHint();
}

function pause(m, items = false) {
    if (!m || m.stage === 'done' || m.paused) return;
    m.paused = true;
    swipe = null;
    sound.stopSpeech();
    if (items) showItemMenu(m);
    else showDuelPause();
}

function resume(m) {
    closeAllModals();
    m.paused = false;
    if (m.stage === 'hearing') readQuestion(m);
    lastTick = performance.now();
}

export function closeDuelDialog() {
    if ($('modal-duel').classList.contains('hidden')) return false;
    if (match?.paused) resume(match);
    else closeAllModals();
    return true;
}

function act(button) {
    const m = match;
    const data = button.dataset;
    if (data.match || data.rival || data.strength) {
        if (data.match) config.mode = data.match;
        if (data.rival) config.rival = Number(data.rival);
        if (data.strength) config.strength = data.strength;
        lobby();
        const key = data.match ? 'match' : data.rival ? 'rival' : 'strength';
        $('modal-duel').querySelector('[data-' + key + '][aria-pressed=true]').focus();
        return;
    }
    if (data.equip) {
        const i = Number(data.equip);
        if (!league.wins[i]) return;
        league.outfit = league.outfit === i ? null : i;
        if (!saveLeague(league)) showToast('현재 화면에서만 장착돼요.');
        showLeague(league);
        $('modal-duel').querySelector('[data-equip="' + i + '"]').focus();
        return;
    }
    if (data.challenge) {
        config.rival = Number(data.challenge);
        lobby();
        return;
    }
    if (data.power && m?.paused) {
        resume(m);
        power(m, 0, data.power);
        return;
    }
    if (data.word) return sound.speakWord(data.word);
    if (data.clue && m && m.stage !== 'hearing' && !m.paused) {
        const word = m.problem?.word ?? m.sides[0].targets[Number(data.clue)];
        sound.speakWord(word.en, ok => {
            if (!ok && m === match && m.study === 'listen' && m.stage === 'play') {
                m.voiceFail = true;
                paintGuide(m);
            }
        });
        return;
    }
    switch (data.act) {
        case 'dismiss': closeDuelDialog(); break;
        case 'lobby': lobby(); break;
        case 'league': showLeague(league); break;
        case 'start': start(); break;
        case 'stop': finish(m, true); break;
        case 'home': leaveArena(); break;
        case 'replay': start(m.practice); break;
        case 'next-rival': config.rival = (m.rival + 1) % RIVALS.length; lobby(); break;
        case 'practice': start(m.missed); break;
    }
}

function bindArenaBoard() {
    const board = $('my-board');
    board.addEventListener('click', e => {
        const tile = e.target.closest('[data-pos]');
        if (!tile || (e.detail && performance.now() < suppressClick)) return;
        selectCell(match, Number(tile.dataset.pos));
    });
    board.addEventListener('keydown', e => {
        const n = Math.sqrt(board.childElementCount);
        const delta = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!delta) return;
        e.preventDefault();
        const pos = Number(e.target.dataset.pos);
        if (delta === -1 && pos % n === 0 || delta === 1 && pos % n === n - 1) return;
        board.children[pos + delta]?.focus();
    });
    board.addEventListener('pointerdown', e => {
        const tile = e.target.closest('[data-pos]');
        if (!tile || !canMove(match)) return;
        swipe = { id: e.pointerId, pos: Number(tile.dataset.pos), x: e.clientX, y: e.clientY, size: tile.offsetWidth };
        tile.setPointerCapture(e.pointerId);
    });
    board.addEventListener('pointercancel', () => { swipe = null; });
    board.addEventListener('pointerup', e => {
        if (!swipe || swipe.id !== e.pointerId) return;
        const { x, y, pos, size } = swipe;
        swipe = null;
        const dx = e.clientX - x, dy = e.clientY - y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.min(24, size * .46)) return;
        suppressClick = performance.now() + 220;
        const offset = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * Math.sqrt(board.childElementCount);
        attempt(match, pos, pos + offset);
    });
}

export function bindBattle() {
    bindArenaBoard();
    $('btn-duel').addEventListener('click', () => {
        if (config.mode === 'team') config.mode = 'score';
        lobby();
    });
    $('btn-team').addEventListener('click', () => {
        Object.assign(config, { mode: 'team', rival: 1 });
        lobby();
    });
    $('btn-league').addEventListener('click', () => showLeague(league));
    $('modal-duel').addEventListener('input', e => {
        if (e.target.id !== 'team-turns') return;
        config.turns = e.target.valueAsNumber;
        $('team-count').textContent = config.turns + '명';
    });
    for (const id of ['modal-duel', 'screen-arena']) {
        $(id).addEventListener('click', e => {
            const button = e.target.closest('button');
            if (button && !button.disabled && !button.hasAttribute('data-pos')) act(button);
        });
    }
    $('duel-exit').addEventListener('click', leaveArena);
    $('duel-pause').addEventListener('click', () => pause(match));
    $('duel-sound').addEventListener('click', () => {
        sound.cycleMode();
        soundLabel();
        if (match.stage === 'hearing') readQuestion(match);
        else paintGuide(match);
    });
    $('duel-next').addEventListener('click', () => advance(match));
    $('duel-hint').addEventListener('click', () => hint(match));
    $('duel-shuffle').addEventListener('click', () => {
        const m = match;
        if (!canMove(m) || m.problem) return;
        m.sides[0] = rescue(m.sides[0], Math.random, true);
        m.selected = null;
        paintBoard(m, 0);
        sound.playShuffle();
    });
    $('duel-item').addEventListener('click', () => {
        const m = match;
        if (!canMove(m) || m.problem) return;
        if (m.mode === 'attack') return pause(m, true);
        const p = m.sides[0];
        if (!p.magnets) return;
        const grid = magnetBoard(p.grid, p.currentPack.words, activeTargets(p), Math.random);
        if (!grid) return announce(m, '먼저 보드를 섞은 뒤 다시 해 봐요!');
        m.sides[0] = { ...p, grid, magnets: p.magnets - 1 };
        paintBoard(m, 0);
        paintGuide(m);
        hint(m);
    });
    window.addEventListener('keydown', e => {
        if (!match || match.stage === 'done' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key.toLowerCase() === 'p') {
            if (match.paused) resume(match);
            else pause(match);
        }
    });
    window.addEventListener('hashchange', () => {
        if (match && location.hash.startsWith('#lesson=')) leaveArena();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pause(match);
    });
}
