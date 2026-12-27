import { state, ROWS, COLS } from './state.js';
import { sound } from './audio/soundEngine.js';
import { spawnBurst } from './fx/particleCanvas.js';
import { saveBestScore } from './data/shareCodec.js';
import {
    initBoard, swapTiles, findWordMatches, findOneSwapHints, collectBlast, isStuck, applyGravityAndRefill,
} from './core/boardEngine.js';
import { scoreRound, resultBadge, FEVER_MS } from './core/scoreEngine.js';
import { $ } from './ui/dom.js';
import { closeAllModals } from './ui/modals.js';
import {
    showToast, showScreen, syncHomePackUI, syncRuleButtonsUI, syncSoundButtonUI, setMascotMood,
    renderTargetCards, clearBoardHighlights, renderGrid, updateSelectionVisuals, showPangBanner,
    updateHUD, updateComboBarUI, updateFeverUI, renderReviewLists, stopReadAllTTS,
} from './ui/renderer.js';

function boardOptions() {
    return { words: state.currentPack.words, targets: state.targets, timeLimit: state.timeLimit };
}

function newBoard(isShuffle) {
    state.selectedCell = null;
    state.grid = initBoard({ ...boardOptions(), isShuffle }, Math.random);
}

function pickTargetWords() {
    const pool = [...state.currentPack.words];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.targets = pool.slice(0, Math.min(3, pool.length));
}

function replaceTargetAt(idx) {
    const activeSet = new Set(state.targets.map((t) => t.en));
    const candidates = state.currentPack.words.filter((w) => !activeSet.has(w.en));
    if (candidates.length > 0) {
        state.targets[idx] = candidates[Math.floor(Math.random() * candidates.length)];
    }
}

export function handleTouchStart(e, r, c) {
    if (!state.isPlaying || state.isPaused || state.isAnimating) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    state.touchStart = { r, c, x: t.clientX, y: t.clientY };
}

export function handleTouchEnd(e) {
    if (!state.touchStart || !state.isPlaying || state.isPaused || state.isAnimating) {
        state.touchStart = null;
        return;
    }
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) { state.touchStart = null; return; }

    const dx = t.clientX - state.touchStart.x;
    const dy = t.clientY - state.touchStart.y;
    const { r, c } = state.touchStart;
    state.touchStart = null;

    // 손가락을 24px 이상 밀었을 때 상하좌우 스와이프 스왑
    if (Math.abs(dx) > 24 || Math.abs(dy) > 24) {
        let nr = r;
        let nc = c;
        if (Math.abs(dx) > Math.abs(dy)) nc += dx > 0 ? 1 : -1;
        else nr += dy > 0 ? 1 : -1;

        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            state.selectedCell = null;
            updateSelectionVisuals();
            performSwap(r, c, nr, nc);
        }
    }
}

export function handleTileClick(r, c) {
    if (!state.isPlaying || state.isPaused || state.isAnimating) return;
    clearBoardHighlights();
    resetIdleHintTimer();

    if (!state.selectedCell) {
        state.selectedCell = { r, c };
        sound.playSelect();
        updateSelectionVisuals();
        setMascotMood('normal', '반짝이는 상·하·좌·우 옆 블록을 눌러 바꿔요! ✨');
        return;
    }

    const prev = state.selectedCell;
    // 같은 블록 재클릭 시 선택 해제
    if (prev.r === r && prev.c === c) {
        state.selectedCell = null;
        sound.playPop();
        updateSelectionVisuals();
        setMascotMood('normal', '상·하·좌·우 바로 옆 블록을 뿅! 바꿔보아요 🐥');
        return;
    }

    // 상하좌우 인접 블록끼리만 교환 가능 (멀리 있는 블록 클릭 시 새 블록으로 선택 전환)
    const manhattan = Math.abs(prev.r - r) + Math.abs(prev.c - c);
    if (manhattan !== 1) {
        state.selectedCell = { r, c };
        sound.playSelect();
        updateSelectionVisuals();
        setMascotMood('normal', '상·하·좌·우 바로 옆 블록하고만 바꿀 수 있어요! 🎀');
        return;
    }

    state.selectedCell = null;
    updateSelectionVisuals();
    performSwap(prev.r, prev.c, r, c);
}

// 모달이 열리면 다음 처리 단계로 넘어가지 않는다. 세션이 바뀌면 호출자가 중단한다.
async function delay(ms, token) {
    await new Promise(resolve => setTimeout(resolve, ms));
    while (state.isPaused && token === state.sessionToken) {
        await new Promise(resolve => setTimeout(resolve, 100));
    }
}

async function performSwap(r1, c1, r2, c2) {
    if (state.isAnimating || !state.isPlaying) return;
    const token = state.sessionToken;
    state.isAnimating = true;
    clearBoardHighlights();

    const el1 = document.querySelector(`[data-r="${r1}"][data-c="${c1}"]`);
    const el2 = document.querySelector(`[data-r="${r2}"][data-c="${c2}"]`);
    sound.playSwap();

    // 시각적 슬라이드 이동 연출
    if (el1 && el2) {
        const rect1 = el1.getBoundingClientRect();
        const rect2 = el2.getBoundingClientRect();
        const dx = rect2.left - rect1.left;
        const dy = rect2.top - rect1.top;
        el1.style.zIndex = '20';
        el2.style.zIndex = '20';
        el1.style.transform = `translate(${dx}px, ${dy}px) scale(1.06)`;
        el2.style.transform = `translate(${-dx}px, ${-dy}px) scale(1.06)`;
    }

    await delay(175, token);
    if (token !== state.sessionToken) return;

    // 실제 데이터 교환
    const beforeSwap = state.grid;
    state.grid = swapTiles(beforeSwap, r1, c1, r2, c2);
    const matches = findWordMatches(state.grid, state.currentPack.words);

    if (matches.length === 0) {
        if (state.allowFreeMove) {
            // 무조건 자리 교환 유지 (초등학생 자유 조립 모드)
            renderGrid();
            state.isAnimating = false;
            setMascotMood('normal', '좋아요! 한 번 더 옆 블록과 바꿔 단어를 완성해요 🐥');
            resetIdleHintTimer();
            return;
        } else {
            // 클래식 모드: 단어가 안 만들어지면 원래 자리로 복귀
            state.grid = beforeSwap;
            sound.playReject();
            renderGrid();
            const b1 = document.querySelector(`[data-r="${r1}"][data-c="${c1}"]`);
            const b2 = document.querySelector(`[data-r="${r2}"][data-c="${c2}"]`);
            if (b1) b1.classList.add('tile-shake');
            if (b2) b2.classList.add('tile-shake');
            setMascotMood('normal', '아쉽다! 단어가 완성되는 옆 블록과 바꿔보아요 🐥');
            await delay(320, token);
            if (token !== state.sessionToken) return;
            state.isAnimating = false;
            resetIdleHintTimer();
            return;
        }
    }

    renderGrid();
    await resolveMatchLoop(matches, token);
    if (token !== state.sessionToken) return;

    state.isAnimating = false;
    resetIdleHintTimer();
}

async function resolveMatchLoop(initialMatches, token) {
    let currentMatches = initialMatches;
    let chainLevel = 1;
    while (currentMatches.length && token === state.sessionToken) {
        const blast = collectBlast(state.grid, currentMatches);
        const round = scoreRound(state, currentMatches, blast, chainLevel);
        Object.assign(state, round.updates);
        const { gainedScore, clearedTargetIndices, timeBonus, spawnSpecial } = round;
        clearedTargetIndices.forEach(replaceTargetAt);
        if (round.startFever) triggerFeverMode();
        const hasSpecialBlast = blast.hasSpecial;
        const hitTargetBonus = clearedTargetIndices.length > 0;
        updateHUD();
        updateFeverUI();
        renderTargetCards(clearedTargetIndices);
        showPangBanner(currentMatches, gainedScore, chainLevel, hasSpecialBlast, timeBonus, hitTargetBonus);

        const firstWord = currentMatches[0].wordObj;
        setMascotMood(
            'cheer',
            chainLevel >= 2
                ? `우와! ${chainLevel}연쇄 ${firstWord.en} 팡팡! 대단해요! 💖`
                : `${firstWord.emoji} ${firstWord.en}(${firstWord.ko}) 팡! 최고예요! ✨`,
            1650
        );

        // 효과음 + 원어민 발음 + 파티클 폭죽
        sound.playPang(chainLevel);
        if (chainLevel === 1) {
            setTimeout(() => {
                if (token === state.sessionToken && !state.isPaused) sound.speakWord(firstWord.en);
            }, 160);
        }

        const shellRect = $('app-shell').getBoundingClientRect();
        blast.cells.forEach(({ r, c }) => {
            const el = document.querySelector(`[data-r="${r}"][data-c="${c}"]`);
            if (el) {
                el.classList.add('tile-matching');
                const rect = el.getBoundingClientRect();
                spawnBurst(
                    rect.left - shellRect.left + rect.width / 2,
                    rect.top - shellRect.top + rect.height / 2,
                    hasSpecialBlast ? 14 : 9
                );
            }
        });

        await delay(440, token);
        if (token !== state.sessionToken) return;

        state.grid = applyGravityAndRefill(state.grid, {
            ...boardOptions(), cells: blast.cells, spawnSpecial,
        }, Math.random);
        if (spawnSpecial) {
            showToast(
                spawnSpecial.type === 'bolt'
                    ? '⚡ 5글자 이상 대성공! 번개 알파벳 탄생!'
                    : '💣 4글자 완성! 폭탄 알파벳 탄생!',
                1700
            );
        }
        renderGrid(true);
        await delay(300, token);
        if (token !== state.sessionToken) return;
        currentMatches = findWordMatches(state.grid, state.currentPack.words);
        chainLevel++;
        // AAA, AAAA 등 반복 철자만 있는 맞춤 단어장의 무한 자동 연쇄를 방지한다.
        if (chainLevel > 20 && currentMatches.length) {
            newBoard(true);
            renderGrid(true);
            showToast('긴 연쇄를 마치고 새 보드로 섞었어요!');
            return;
        }
    }
    ensurePlayable();
}

export function ensurePlayable() {
    if (state.isPlaying && !state.allowFreeMove && isStuck(state.grid, state.currentPack.words)) {
        showToast('✨ 새 영단어를 만들 수 있게 보드를 반짝 섞었어요!');
        sound.playShuffle();
        newBoard(true);
        renderGrid(true);
    }
}

function triggerFeverMode() {
    state.isFever = true;
    state.feverGauge = 100;
    updateFeverUI();
    setMascotMood('fever', '🔥 우와~ 피버 타임! 10초 동안 점수 2배예요! 💛');
    showToast('🔥 피버 타임 발동! 10초 동안 모든 점수 2배!');
    state.feverRemainMs = FEVER_MS;
}

export function showSwapHint(isAuto = false) {
    if (!state.isPlaying || state.isPaused || state.isAnimating) return;
    clearBoardHighlights();
    const hints = findOneSwapHints(state.grid, state.currentPack.words, state.targets);
    if (hints.length === 0) {
        if (!isAuto) {
            showToast('💡 바로 터지는 짝이 없네요! 🔀 섞기를 눌러 새 보드를 만들어 보세요!');
        }
        return;
    }
    const best = hints[0];
    const el1 = document.querySelector(`[data-r="${best.r1}"][data-c="${best.c1}"]`);
    const el2 = document.querySelector(`[data-r="${best.r2}"][data-c="${best.c2}"]`);
    [el1, el2].forEach((el) => {
        if (!el) return;
        el.classList.add('tile-hint');
        const badge = document.createElement('span');
        badge.className = 'tile-hint-badge';
        badge.textContent = '⇄';
        el.appendChild(badge);
    });
    if (!isAuto) {
        sound.playHint();
        setMascotMood('normal', '💡 빨간 ⇄ 표시된 두 옆 블록을 차례로 눌러보아요!');
        showToast('💡 빨간 ⇄ 표시된 이웃 두 블록을 차례로 클릭해 보세요!');
    }
}

function resetIdleHintTimer() {
    if (state.idleHintTimerId) clearTimeout(state.idleHintTimerId);
    if (!state.isPlaying || state.isPaused) return;
    state.idleHintTimerId = setTimeout(() => {
        if (state.isPlaying && !state.isPaused && !state.isAnimating) {
            showSwapHint(true);
        }
    }, 9500);
}

export function shuffleBoard() {
    if (state.isAnimating || state.isPaused) return;
    sound.playShuffle();
    state.selectedCell = null;
    clearBoardHighlights();
    newBoard(true);
    renderGrid(true);
    setMascotMood('cheer', '🔀 반짝반짝 새 보드로 섞어드렸어요!', 1500);
    resetIdleHintTimer();
    showToast('🔀 보드를 새롭게 섞었어요! 숨어있는 영단어를 찾아보세요!');
}

function stopTimers() {
    if (state.timerIntervalId) { clearInterval(state.timerIntervalId); state.timerIntervalId = null; }
    if (state.comboIntervalId) { clearInterval(state.comboIntervalId); state.comboIntervalId = null; }
    $('pang-banner').classList.add('hidden');
    if (state.idleHintTimerId) { clearTimeout(state.idleHintTimerId); state.idleHintTimerId = null; }
    if (state.pangBannerTimerId) { clearTimeout(state.pangBannerTimerId); state.pangBannerTimerId = null; }
    if (state.mascotResetTimerId) { clearTimeout(state.mascotResetTimerId); state.mascotResetTimerId = null; }
}

function startTimers() {
    stopTimers();

    if (state.timeLimit > 0) {
        state.timerIntervalId = setInterval(() => {
            if (!state.isPlaying || state.isPaused) return;
            state.timeLeft -= 1;
            updateHUD();
            if (state.timeLeft <= 5 && state.timeLeft > 0) {
                sound.playTick();
            }
            if (state.timeLeft <= 0) {
                endGame();
            }
        }, 1000);
    }

    state.comboIntervalId = setInterval(() => {
        if (!state.isPlaying || state.isPaused) return;
        if (state.isFever) {
            state.feverRemainMs -= 100;
            if (state.feverRemainMs <= 0) {
                state.isFever = false;
                state.feverGauge = 0;
                updateFeverUI();
                setMascotMood('normal', '상·하·좌·우 바로 옆 블록을 뿅! 바꿔보아요 🐥');
            }
        }
        if (state.isAnimating) return;
        if (state.combo > 0) {
            state.comboRemainMs -= 100;
            if (state.comboRemainMs <= 0) {
                state.combo = 0;
                state.comboRemainMs = 0;
                updateHUD();
            } else {
                updateComboBarUI();
            }
        }
    }, 100);
}

export function startGame() {
    stopTimers();
    stopReadAllTTS();
    closeAllModals();

    state.sessionToken += 1;
    state.isPlaying = true;
    state.isPaused = false;
    state.isAnimating = false;
    state.selectedCell = null;
    state.activeListenIdx = -1;

    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.comboRemainMs = 0;
    state.feverGauge = 0;
    state.feverRemainMs = 0;
    state.isFever = false;
    state.clearedWordsMap = {};
    state.totalClearedCount = 0;
    state.timeLeft = state.timeLimit;

    pickTargetWords();
    try {
        newBoard(false);
    } catch (error) {
        goHome();
        showToast(error.message);
        return;
    }

    showScreen('game');
    updateHUD();
    updateFeverUI();
    syncRuleButtonsUI();
    syncSoundButtonUI();
    renderTargetCards();
    renderGrid(true);
    setMascotMood('normal', '상·하·좌·우 바로 옆 블록을 뿅! 바꿔보아요 🐥');

    startTimers();
    resetIdleHintTimer();
}

function stopGame() {
    state.sessionToken += 1;
    state.isPlaying = false;
    state.isPaused = false;
    state.isAnimating = false;
    stopTimers();
    closeAllModals();
    state.touchStart = null;
    stopReadAllTTS();
}

export function goHome() {
    stopGame();
    showScreen('home');
}

export function resumeGame() {
    closeAllModals();
    state.isPaused = false;
    resetIdleHintTimer();
}

export function endGame() {
    stopGame();
    sound.playGameOver();
    if (state.score > state.bestScore) {
        state.bestScore = state.score;
        if (!saveBestScore(state.bestScore)) showToast('저장 공간을 확인해 주세요. 최고 점수를 저장하지 못했어요.');
    }
    syncHomePackUI();
    const { stars, badge } = resultBadge(state.score, state.totalClearedCount);
    if ($('result-stars')) $('result-stars').textContent = stars;
    if ($('res-title-badge')) $('res-title-badge').textContent = badge;
    if ($('res-score')) $('res-score').textContent = state.score.toLocaleString();
    if ($('res-words')) $('res-words').textContent = `${state.totalClearedCount}개`;
    if ($('res-max-combo')) $('res-max-combo').textContent = `${state.maxCombo}콤보`;

    renderReviewLists();
    showScreen('result');

    // 축하 폭죽
    const shell = $('app-shell');
    if (shell) {
        spawnBurst(shell.clientWidth * 0.25, 130, 18);
        spawnBurst(shell.clientWidth * 0.75, 130, 18);
    }
}
