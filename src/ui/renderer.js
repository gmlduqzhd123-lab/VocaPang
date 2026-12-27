import { state, ROWS, COLS, COMBO_WINDOW_MS } from '../state.js';
import { WORD_PRESETS } from '../data/presets.js';
import { sound } from '../audio/soundEngine.js';
import { resizeFxCanvas } from '../fx/particleCanvas.js';
import { $, escapeText } from './dom.js';

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

export function showToast(msg, duration = 2200) {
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
    ['home', 'game', 'result'].forEach((s) => {
        const el = $(`screen-${s}`);
        if (el) el.classList.toggle('hidden', s !== name);
    });
    resizeFxCanvas();
    window.scrollTo(0, 0);
}

// 저장·공유할 때는 교과서 단원명을 그대로 유지하고, 좁은 카드에만 짧은 이름을 쓴다.
const packLabels = {
    g3_animals: '동물 친구들',
    g3_fruits: '과일과 음식',
    g4_school: '교실 물건',
    g4_colors: '색깔과 날씨',
    g5_actions: '동작 동사',
    g6_world: '꿈과 감정',
};

export function packSummary({ title, words }) {
    const preset = WORD_PRESETS.find(p => p.title === title);
    return {
        label: packLabels[preset?.id] ?? title,
        grade: preset ? preset.title.split(' ')[0] : '',
        count: `${words.length}단어`,
        icon: preset?.id === 'g3_animals' ? '' : preset?.words[0].emoji ?? '📚',
    };
}

export function syncHomePackUI() {
    const { label, grade, count, icon } = packSummary(state.currentPack);
    $('ui-pack-name').textContent = label;
    $('ui-pack-grade').textContent = grade;
    $('ui-pack-count').textContent = count;
    $('pack-art').classList.toggle('toy-cat', !icon);
    $('pack-art').textContent = icon;
    $('btn-open-teacher').title = `단어 설정 · ${state.currentPack.title}`;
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
        btn.className = 'btn-3d bg-sky-100 text-sky-800 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border border-sky-200';
    } else if (sound.mode === 'slow') {
        btn.textContent = '🐢 느리게';
        btn.className = 'btn-3d bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border border-emerald-200';
    } else {
        btn.textContent = '🔇 음소거';
        btn.className = 'btn-3d bg-slate-200 text-slate-600 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border border-slate-300';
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
    const isCheer = mood === 'cheer' || mood === 'fever';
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

    state.targets.forEach((w, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        const isNew = popIndices.includes(idx);
        const isActiveListen = state.mode === 'listen' && state.activeListenIdx === idx;
        card.className = `btn-3d bg-white rounded-xl p-1.5 border-2 text-center flex flex-col items-center justify-center min-h-[60px] transition ${
            isActiveListen ? 'border-rose-400 bg-rose-50' : 'border-sky-200 hover:border-sky-400'
        } ${isNew ? 'target-card-new' : ''}`;

        if (state.mode === 'easy') {
            card.innerHTML = `
                <div class="text-base leading-none">${escapeText(w.emoji)}</div>
                <div class="font-alpha text-xs sm:text-sm font-bold text-slate-800 tracking-wide mt-0.5">${w.en}</div>
                <div class="text-[10px] font-bold text-sky-600 leading-tight">${escapeText(w.ko)}</div>
            `;
        } else if (state.mode === 'quiz') {
            const blanks = w.en[0] + ' ' + Array(w.en.length - 1).fill('_').join(' ');
            card.innerHTML = `
                <div class="text-base leading-none">${escapeText(w.emoji)}</div>
                <div class="text-[11px] font-bold text-slate-800 mt-0.5">${escapeText(w.ko)}</div>
                <div class="font-alpha text-[11px] font-bold text-rose-500 tracking-widest mt-0.5">${blanks}</div>
            `;
        } else {
            card.innerHTML = `
                <div class="text-lg leading-none">🔊</div>
                <div class="text-[11px] font-bold text-indigo-700 mt-0.5">${idx + 1}번 단어</div>
                <div class="text-[10px] text-slate-600 font-bold">${w.en.length}글자 듣기</div>
            `;
        }

        card.addEventListener('click', () => {
            sound.speakWord(w.en);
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
    board.innerHTML = '';

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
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
            let specialCls = '';
            let specialBadge = '';

            if (tile.special === 'bomb') {
                specialCls = 'tile-special-bomb';
                specialBadge = '<span class="special-badge">💣</span>';
            } else if (tile.special === 'bolt') {
                specialCls = 'tile-special-bolt';
                specialBadge = '<span class="special-badge">⚡</span>';
            } else if (tile.special === 'time') {
                specialCls = 'tile-special-time';
                specialBadge = '<span class="special-badge">⏰</span>';
            }

            cellEl.className = `alpha-tile ${colorCls} ${specialCls} ${dropCls}`;
            cellEl.innerHTML = `<span>${tile.letter}</span>${specialBadge}`;
            board.appendChild(cellEl);
        }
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
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            const adjEl = document.querySelector(`[data-r="${nr}"][data-c="${nc}"]`);
            if (adjEl) adjEl.classList.add('tile-adjacent');
        }
    });
}

export function showPangBanner(matches, scoreGain, chainLevel, hasSpecial, timeBonus, hitTarget) {
    const el = $('pang-banner');
    if (!el) return;
    const main = matches[0].wordObj;
    const chainBadge = chainLevel >= 2 ? `<div class="text-xs font-black text-amber-300">⚡ ${chainLevel}연쇄 CHAIN PANG!</div>` : '';
    const extra = [
        hitTarget ? '🎯목표 보너스' : '',
        hasSpecial ? '💥특수 대폭발' : '',
        timeBonus > 0 ? `⏰+${timeBonus}초` : ''
    ].filter(Boolean).join(' · ');

    el.innerHTML = `
        <div class="pang-bubble text-white rounded-3xl px-4 py-2.5 border-4 border-white shadow-2xl">
            ${chainBadge}
            <div class="font-alpha text-2xl font-bold tracking-wider drop-shadow">${escapeText(main.emoji)} ${main.en}!</div>
            <div class="text-xs font-bold text-amber-100">${escapeText(main.ko)} · +${scoreGain}점</div>
            ${extra ? `<div class="text-[10px] font-bold text-white/95 mt-0.5">${extra}</div>` : ''}
        </div>
    `;

    el.classList.remove('hidden', 'pang-banner-anim');
    void el.offsetWidth;
    el.classList.add('pang-banner-anim');

    if (state.pangBannerTimerId) clearTimeout(state.pangBannerTimerId);
    state.pangBannerTimerId = setTimeout(() => {
        el.classList.add('hidden');
        el.classList.remove('pang-banner-anim');
    }, 1150);
}

export function updateHUD() {
    if ($('ui-score')) $('ui-score').textContent = state.score.toLocaleString();
    if ($('ui-combo')) $('ui-combo').textContent = state.combo;
    if ($('ui-cleared-count')) $('ui-cleared-count').textContent = `${state.totalClearedCount}단어 팡!`;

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
    if (bar) bar.style.width = `${state.feverGauge}%`;
    if (label) {
        label.textContent = state.isFever ? '🔥 FEVER x2!' : '🔥 FEVER';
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
            chip.innerHTML = `<span>${escapeText(wordObj.emoji)}</span><span class="font-alpha text-slate-800">${wordObj.en}</span><span class="text-sky-600 text-[10px]">${escapeText(wordObj.ko)}</span><span class="bg-amber-100 text-amber-800 text-[10px] px-1.5 rounded-full">×${count}</span>`;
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
            chip.innerHTML = `<span>${escapeText(w.emoji)}</span><span class="font-alpha text-slate-700">${w.en}</span><span class="text-rose-500 text-[10px]">${escapeText(w.ko)}</span>`;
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
