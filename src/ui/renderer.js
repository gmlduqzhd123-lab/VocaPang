import { BOSS_GOAL } from '../core/library.js';
import { boardSize } from '../core/boardEngine.js';
import { state, COMBO_WINDOW_MS } from '../state.js';
import { setInfo } from '../data/presets.js';
import { ITEMS } from '../core/specials.js';
import { missionTheme } from '../core/mission.js';
import { FEVER_MS } from '../core/scoreEngine.js';
import { sound } from '../audio/soundEngine.js';
import { resizeFxCanvas } from '../fx/particleCanvas.js';
import { $, escapeText } from './dom.js';

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

export function showToast(msg, duration = 2200) {
    if (state.isPlaying && !state.isPaused) {
        setMascotMood('normal', msg, duration);
        return;
    }
    const el = $('ui-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('opacity-0');
    el.classList.add('opacity-100');
    if (state.toastTimerId) clearTimeout(state.toastTimerId);
    state.toastTimerId = setTimeout(() => {
        el.classList.remove('opacity-100');
        el.classList.add('opacity-0');
    }, duration);
}

export function showScreen(name) {
    document.body.dataset.screen = name;
    $('ui-toast').classList.add('opacity-0');
    $('ui-toast').classList.remove('opacity-100');
    $('screen-game').scrollTop = 0;
    ['home', 'game', 'result'].forEach((s) => {
        const el = $(`screen-${s}`);
        if (el) el.classList.toggle('hidden', s !== name);
    });
    resizeFxCanvas();
    window.scrollTo(0, 0);
}

// 저장·공유할 때는 교과서 단원명을 그대로 유지하고, 좁은 카드에만 짧은 이름을 쓴다.
export function packSummary(pack) {
    const preset = setInfo(pack);
    const size = boardSize(pack.words);
    return {
        label: preset?.label ?? pack.title,
        grade: size > 6 ? size + '칸' : preset ? (preset.grade ? preset.grade + '학년' : '특별') : '',
        count: pack.words.length + '단어',
        icon: preset?.id === 'g3_animals' ? '' : preset?.icon ?? (pack.id.startsWith('boss-') ? '👑' : '📚'),
    };
}

export function syncHomePackUI() {
    const { label, grade, count, icon } = packSummary(state.currentPack);
    $('ui-pack-name').textContent = label;
    $('ui-pack-name').classList.toggle('long-name', label.length > 6);
    $('ui-pack-grade').textContent = grade;
    $('ui-pack-count').textContent = count;
    $('pack-art').classList.toggle('toy-cat', !icon);
    $('pack-art').textContent = icon;
    $('btn-open-teacher').title = `단어 도서관 · ${state.currentPack.title}`;
    $('ui-best-score').textContent = state.bestScore.toLocaleString();
    $('best-record').hidden = !state.bestScore;
}

export function syncRuleButtonsUI() {
    const label = state.allowFreeMove ? '무조건 교환' : '완성 시만';
    for (const id of ['btn-home-freemove', 'btn-toggle-freemove']) {
        $(id).textContent = label;
        $(id).setAttribute('aria-label', `자리 교환 규칙 바꾸기, 현재 ${label}`);
    }
}

export function syncSoundButtonUI() {
    const btn = $('btn-sound-toggle');
    if (!btn) return;
    if (sound.mode === 'normal') {
        btn.textContent = '🔊 표준';
        btn.className = 'btn-3d bg-sky-100 text-sky-800 border border-sky-200';
    } else if (sound.mode === 'slow') {
        btn.textContent = '🐢 느리게';
        btn.className = 'btn-3d bg-emerald-100 text-emerald-800 border border-emerald-200';
    } else {
        btn.textContent = '🔇 음소거';
        btn.className = 'btn-3d bg-slate-200 text-slate-600 border border-slate-300';
    }
}

/**
 * 게임 중 귀여운 병아리 마스코트 표정 및 응원 말풍선 갱신
 */
export function setMascotMood(mood, speechText, autoResetMs = 0) {
    const wrap = $('game-mascot-wrap');
    const eyesNormal = $('mascot-eyes-normal');
    const eyesCheer = $('mascot-eyes-cheer');
    const speech = $('mascot-speech');
    if (!wrap || !eyesNormal || !eyesCheer || !speech) return;

    if (speechText) speech.textContent = speechText;
    const isCheer = mood === 'cheer' || mood === 'fever' || mood === 'spin' || mood === 'crown';
    wrap.dataset.mood = mood;
    eyesNormal.classList.toggle('hidden', isCheer);
    eyesCheer.classList.toggle('hidden', !isCheer);

    wrap.classList.remove('mascot-cheer');
    if (isCheer) {
        void wrap.offsetWidth;
        wrap.classList.add('mascot-cheer');
    }

    if (state.mascotResetTimerId) clearTimeout(state.mascotResetTimerId);
    if (autoResetMs > 0) {
        state.mascotResetTimerId = setTimeout(() => {
            wrap.classList.remove('mascot-cheer');
            eyesNormal.classList.remove('hidden');
            eyesCheer.classList.add('hidden');
            wrap.dataset.mood = state.isFever ? 'fever' : 'look';
            speech.textContent = state.isFever
                ? '🔥 피버 타임! 지금 터뜨리면 점수 2배예요! 💛'
                : '상·하·좌·우 바로 옆 블록을 뿅! 바꿔보아요 🐥';
        }, autoResetMs);
    }
}

function getConsonantColorClass(ch) {
    const code = ch.charCodeAt(0) % 3;
    if (code === 0) return 'tile-cons-sky';
    if (code === 1) return 'tile-cons-mint';
    return 'tile-cons-lav';
}

export function renderTargetCards(popIndices = []) {
    const wrap = $('ui-target-cards');
    if (!wrap) return;
    wrap.innerHTML = '';
    const [icon, title] = missionTheme(state.currentPack);
    $('mission-title').textContent = icon + ' ' + title;
    $('mission-count').textContent = state.doneTargets.length + ' / ' + state.targets.length;
    Array.from($('mission-dots').children).forEach((dot, i) => dot.classList.toggle('collected', i < state.doneTargets.length));
    $('mission-dots').parentElement.classList.toggle('opened', state.doneTargets.length === state.targets.length);
    $('magnet-count').textContent = state.magnets;
    $('btn-magnet').classList.toggle('charged', state.magnets > 0);
    $('btn-magnet').setAttribute('aria-label', '알파벳 자석 ' + state.magnets + '개. 목표 글자 모으기');

    state.targets.forEach((w, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        const isNew = popIndices.includes(idx);
        const isActiveListen = state.mode === 'listen' && state.activeListenIdx === idx;
        card.className = `btn-3d bg-white rounded-xl p-1.5 border-2 text-center flex flex-col items-center justify-center min-h-[60px] transition ${
            isActiveListen ? 'border-rose-400 bg-rose-50' : 'border-sky-200 hover:border-sky-400'
        } ${isNew ? 'target-card-new' : ''}`;

        const done = state.doneTargets.includes(w.en);
        card.style.setProperty('--letters', w.en.length);
        card.classList.toggle('mission-done', done);
        card.title = done ? '완료! 다시 듣기' : '누르면 발음과 첫 글자 힌트';
        if (done || state.mode === 'easy') {
            card.innerHTML = `
                <div class="text-base leading-none">${escapeText(w.emoji)}</div>
                <div class="font-alpha text-slate-800 mt-0.5">${w.en}</div>
                <div class="text-sky-800">${escapeText(w.ko)}</div>
            `;
        } else if (state.mode === 'quiz') {
            // 뜻을 생략한 단어는 기존 저장본과 공유 링크에도 영어 철자가 뜻으로 들어 있다.
            const clue = w.ko.trim().toUpperCase() === w.en ? `${w.en.length}글자` : w.ko;
            // 긴 단어는 첫 글자를 줄이지 않고 남은 폭을 같은 크기의 빈칸으로 나눈다.
            const long = w.en.length > 6;
            const blanks = long ? w.en[0] + '<i aria-hidden="true"></i>'.repeat(w.en.length - 1)
                : w.en[0] + ' ' + Array(w.en.length - 1).fill('_').join(' ');
            card.innerHTML = `
                <div class="text-base leading-none">${escapeText(w.emoji)}</div>
                <div class="text-slate-800 mt-0.5">${escapeText(clue)}</div>
                <div class="font-alpha quiz-blanks text-rose-700 mt-0.5${long ? ' long-clue' : ''}" aria-label="첫 글자 ${w.en[0]}, ${w.en.length}글자">${blanks}</div>
            `;
        } else {
            card.innerHTML = `
                <div class="text-lg leading-none">🔊</div>
                <div class="text-indigo-800 mt-0.5">${idx + 1}번 단어</div>
                <div class="text-slate-600">${w.en.length}글자 듣기</div>
            `;
        }

        if (done) card.insertAdjacentHTML('beforeend', '<span class="mission-check" aria-label="완료">✓</span>');
        card.addEventListener('click', () => {
            if (state.isAnimating) return;
            sound.speakWord(w.en);
            if (done) return;
            if (state.mode === 'listen') {
                state.activeListenIdx = idx;
                renderTargetCards();
            }
            highlightFirstLetterOnBoard(w.en[0]);
            setMascotMood('normal', `🔊 "${w.en[0]}..." 소리를 잘 듣고 보드에서 찾아봐요! 🐥`);
        });

        wrap.appendChild(card);
    });
}

function highlightFirstLetterOnBoard(firstChar) {
    clearBoardHighlights();
    document.querySelectorAll('.alpha-tile').forEach((el) => {
        const r = parseInt(el.dataset.r, 10);
        const c = parseInt(el.dataset.c, 10);
        if (state.grid[r] && state.grid[r][c] && state.grid[r][c].letter === firstChar) {
            el.classList.add('tile-first-guide');
        }
    });
    setTimeout(() => {
        document.querySelectorAll('.tile-first-guide').forEach((el) => el.classList.remove('tile-first-guide'));
    }, 1300);
}

export function clearBoardHighlights() {
    document.querySelectorAll('.tile-hint, .tile-first-guide').forEach((el) => {
        el.classList.remove('tile-hint', 'tile-first-guide');
    });
    document.querySelectorAll('.tile-hint-badge').forEach((b) => b.remove());
}

export function renderGrid(animateDrops = false) {
    const board = $('game-board');
    if (!board) return;
    const focused = board.contains(document.activeElement) ? document.activeElement.dataset : null;
    const size = state.grid.length;
    board.style.setProperty('--side', size);
    board.style.gridTemplateColumns = 'repeat(' + size + ', minmax(0, 1fr))';
    board.classList.toggle('expanded', size > 6);
    board.setAttribute('aria-label', size + '행 ' + size + '열 알파벳 퍼즐판');
    board.innerHTML = '';

    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            const tile = state.grid[r][c];
            const cellEl = document.createElement('button');
            cellEl.type = 'button';
            cellEl.dataset.r = r;
            cellEl.dataset.c = c;

            if (!tile) {
                cellEl.className = 'alpha-tile opacity-0 pointer-events-none';
                board.appendChild(cellEl);
                continue;
            }

            const colorCls = VOWELS.has(tile.letter) ? 'tile-vowel' : getConsonantColorClass(tile.letter);
            const dropCls = animateDrops && tile.isNew ? 'tile-drop' : '';
            const item = ITEMS[tile.special];
            const specialCls = item ? 'tile-special tile-special-' + tile.special : '';
            const specialBadge = item ? '<span class="special-badge" aria-hidden="true">' + item.icon + '</span>' : '';
            if (item) cellEl.title = item.name;
            cellEl.setAttribute('aria-label', tile.letter + (item ? ' ' + item.name : ''));
            cellEl.className = `alpha-tile ${colorCls} ${specialCls} ${dropCls}`;
            if (tile.awarded && animateDrops) cellEl.classList.add('item-born');
            if (dropCls) cellEl.style.setProperty('--fall', tile.fall ?? r + 1);
            cellEl.innerHTML = `<span>${tile.letter}</span>${specialBadge}`;
            board.appendChild(cellEl);
        }
    }
    if (animateDrops) {
        const step = board.children[size].offsetTop - board.children[0].offsetTop;
        board.style.setProperty('--row-step', step + 'px');
    }
    updateSelectionVisuals();
    if (focused) board.querySelector(`[data-r="${focused.r}"][data-c="${focused.c}"]`)?.focus({ preventScroll: true });
}

export function updateSelectionVisuals() {
    document.querySelectorAll('.alpha-tile').forEach((el) => {
        el.classList.remove('tile-selected', 'tile-adjacent');
        el.setAttribute('aria-pressed', 'false');
    });
    if (!state.selectedCell) return;

    const { r, c } = state.selectedCell;
    const selEl = document.querySelector(`[data-r="${r}"][data-c="${c}"]`);
    selEl?.classList.add('tile-selected');
    selEl?.setAttribute('aria-pressed', 'true');

    // 상·하·좌·우 4방향 교환 가능 블록 반짝 표시
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        if (state.grid[nr]?.[nc]) {
            const adjEl = document.querySelector(`[data-r="${nr}"][data-c="${nc}"]`);
            if (adjEl) adjEl.classList.add('tile-adjacent');
        }
    });
}

export function updateHUD() {
    if ($('ui-score')) $('ui-score').textContent = state.score.toLocaleString();
    if ($('ui-combo')) $('ui-combo').textContent = state.combo;
    const boss = $('jelly-boss');
    boss.hidden = !state.isBoss;
    if (state.isBoss) {
        boss.dataset.group = state.currentPack.id.at(-1);
        if (boss.dataset.hits !== String(state.bossHits)) {
            boss.dataset.hits = state.bossHits;
            if (state.bossHits && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
                boss.animate([{ transform: 'scale(1.14,.8)' }, { transform: 'translateY(-15%) rotate(-15deg)' },
                    { transform: 'none' }], { duration: 360, easing: 'ease-out' });
            }
        }
    }
    const counter = $('ui-cleared-count');
    counter.classList.toggle('boss-health', state.isBoss);
    counter.style.setProperty('--hp', 100 * (BOSS_GOAL - state.bossHits) / BOSS_GOAL + '%');
    counter.textContent = state.isBoss ? '👑 체력 ' + (BOSS_GOAL - state.bossHits) + '/' + BOSS_GOAL
        : state.totalClearedCount + '단어 팡!';

    const timerEl = $('ui-timer');
    if (timerEl) {
        if (state.timeLimit === 0) {
            timerEl.textContent = '∞';
            timerEl.classList.remove('timer-urgent');
        } else {
            timerEl.textContent = Math.max(0, state.timeLeft);
            timerEl.classList.toggle('timer-urgent', state.timeLeft <= 10 && state.timeLeft > 0);
        }
    }
    updateComboBarUI();
}

export function updateComboBarUI() {
    const bar = $('ui-combo-bar');
    if (!bar) return;
    const pct = state.combo > 0 ? Math.max(0, (state.comboRemainMs / COMBO_WINDOW_MS) * 100) : 0;
    bar.style.width = `${pct}%`;
}

export function updateFeverUI() {
    const bar = $('ui-fever-bar');
    const label = $('ui-fever-label');
    const boardWrap = $('board-wrapper');
    const gauge = state.isFever ? state.feverRemainMs / FEVER_MS * 100 : state.feverGauge;
    if (bar) bar.style.width = gauge + '%';
    document.body.classList.toggle('fever-on', state.isFever && state.isPlaying);
    if (label) {
        label.textContent = state.isFever ? '🔥 ×2 · ' + Math.ceil(state.feverRemainMs / 1000) + '초' : '🔥 FEVER';
        label.classList.toggle('text-rose-600', state.isFever);
    }
    if (boardWrap) boardWrap.classList.toggle('fever-active', state.isFever);
}

export function renderReviewLists() {
    const clearedWrap = $('res-review-cleared');
    const missedWrap = $('res-review-missed');
    const missedBox = $('res-missed-wrap');
    if (!clearedWrap || !missedWrap || !missedBox) return;

    clearedWrap.innerHTML = '';
    missedWrap.innerHTML = '';

    const clearedEntries = Object.values(state.clearedWordsMap);
    if (clearedEntries.length === 0) {
        clearedWrap.innerHTML = '<div class="text-sm text-slate-600 py-2">아직 완성한 단어가 없어요. 한 번 더 도전해 봐요!</div>';
    } else {
        clearedEntries.forEach(({ wordObj, count }) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.dataset.reviewWord = wordObj.en;
            chip.className = 'review-chip btn-3d bg-white hover:bg-amber-50 px-2.5 py-1.5 rounded-xl border border-sky-200 text-xs font-bold flex items-center gap-1 transition';
            chip.innerHTML = `<span>${escapeText(wordObj.emoji)}</span><span class="font-alpha text-slate-800">${wordObj.en}</span><span class="text-sky-800 text-[10px]">${escapeText(wordObj.ko)}</span><span class="bg-amber-100 text-amber-800 text-[10px] px-1.5 rounded-full">×${count}</span>`;
            chip.addEventListener('click', () => playReviewWord(wordObj.en));
            clearedWrap.appendChild(chip);
        });
    }

    const missedWords = state.currentPack.words.filter((w) => !state.clearedWordsMap[w.en]);
    if (missedWords.length > 0) {
        missedBox.classList.remove('hidden');
        missedWords.forEach((w) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.dataset.reviewWord = w.en;
            chip.className = 'review-chip bg-white/80 hover:bg-rose-50 px-2 py-1 rounded-xl border border-rose-200 text-[11px] font-bold flex items-center gap-1 transition';
            chip.innerHTML = `<span>${escapeText(w.emoji)}</span><span class="font-alpha text-slate-700">${w.en}</span><span class="text-rose-700 text-[10px]">${escapeText(w.ko)}</span>`;
            chip.addEventListener('click', () => playReviewWord(w.en));
            missedWrap.appendChild(chip);
        });
    } else {
        missedBox.classList.add('hidden');
    }
}

function playReviewWord(word) {
    if (state.isReadingAll) stopReadAllTTS();
    sound.speakWord(word);
}

export function stopReadAllTTS() {
    state.isReadingAll = false;
    state.readAllToken += 1;
    sound.stopSpeech();
    document.querySelectorAll('.review-chip').forEach((c) => {
        c.classList.remove('ring-2', 'ring-rose-400', 'bg-amber-100');
    });
    const btn = $('btn-play-all-tts');
    if (btn) btn.textContent = '🔊 전체 연속 듣기';
}

export function toggleReadAllTTS() {
    if (state.isReadingAll) {
        stopReadAllTTS();
        return;
    }
    const chips = Array.from(document.querySelectorAll('.review-chip'));
    if (chips.length === 0) return;

    state.isReadingAll = true;
    const myToken = ++state.readAllToken;
    const btn = $('btn-play-all-tts');
    if (btn) btn.textContent = '⏹️ 듣기 멈춤';

    let idx = 0;
    const playNext = () => {
        if (!state.isReadingAll || myToken !== state.readAllToken) return;
        document.querySelectorAll('.review-chip').forEach((c) => {
            c.classList.remove('ring-2', 'ring-rose-400', 'bg-amber-100');
        });
        if (idx >= chips.length) {
            stopReadAllTTS();
            return;
        }
        const chip = chips[idx++];
        chip.classList.add('ring-2', 'ring-rose-400', 'bg-amber-100');
        chip.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        sound.speakWord(chip.dataset.reviewWord, () => {
            setTimeout(playNext, 380);
        });
    };
    playNext();
}

export function syncSettingsUI() {
    for (const btn of document.querySelectorAll('.mode-btn')) {
        const active = btn.dataset.mode === state.mode;
        btn.setAttribute('aria-pressed', String(active));
    }
    for (const btn of document.querySelectorAll('.time-btn')) {
        const active = Number(btn.dataset.time) === state.timeLimit;
        btn.setAttribute('aria-pressed', String(active));
    }
    syncRuleButtonsUI();
}
