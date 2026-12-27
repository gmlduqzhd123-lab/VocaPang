import { state } from './state.js';
import { BOSS_GOAL, bossGroup, bossHit } from './core/library.js';
import { saveLibrary } from './data/libraryStore.js';
import { setInfo } from './data/presets.js';
import { sound } from './audio/soundEngine.js';
import { clearParticles, spawnBurst } from './fx/particleCanvas.js';
import { slidePair, playBlast, flyToCard, clearEffects } from './fx/gameEffects.js';
import { renderAwards } from './ui/collection.js';
import { recordProgress, saveProgress } from './data/progress.js';
import { activeTargets, drawTargets, missionTheme } from './core/mission.js';
import { swapPower, ITEMS } from './core/specials.js';
import { resolveRound } from './core/round.js';
import { magnetBoard, remixBoard } from './core/refill.js';
import { saveBestScore } from './data/shareCodec.js';
import {
    initBoard, swapTiles, findWordMatches, findOneSwapHints, isStuck,
} from './core/boardEngine.js';
import { resultBadge, FEVER_MS, finalItemBonus, comboPraise } from './core/scoreEngine.js';
import { $ } from './ui/dom.js';
import { closeAllModals } from './ui/modals.js';
import {
    showToast, showScreen, syncHomePackUI, syncRuleButtonsUI, syncSoundButtonUI, setMascotMood,
    renderTargetCards, clearBoardHighlights, renderGrid, updateSelectionVisuals,
    updateHUD, updateComboBarUI, updateFeverUI, renderReviewLists, stopReadAllTTS,
} from './ui/renderer.js';

function boardOptions() {
    return { words: state.currentPack.words, targets: activeTargets(state), timeLimit: state.timeLimit };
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

    const threshold = Math.min(24, $('game-board').clientWidth / state.grid.length * .5);
    if (Math.max(Math.abs(dx), Math.abs(dy)) > threshold) {
        let nr = r;
        let nc = c;
        if (Math.abs(dx) > Math.abs(dy)) nc += dx > 0 ? 1 : -1;
        else nr += dy > 0 ? 1 : -1;

        if (state.grid[nr]?.[nc]) {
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

function setBoardBusy(busy) {
    state.isAnimating = busy;
    $('game-board').setAttribute('aria-busy', String(busy));
}

async function performSwap(r1, c1, r2, c2) {
    if (state.isAnimating || !state.isPlaying || state.isPaused) return;
    const token = state.sessionToken;
    setBoardBusy(true);
    clearBoardHighlights();
    clearEffects();
    const el1 = document.querySelector(`[data-r="${r1}"][data-c="${c1}"]`);
    const el2 = document.querySelector(`[data-r="${r2}"][data-c="${c2}"]`);
    sound.playSwap();
    if (el1 && el2) slidePair(el1, el2);
    await delay(135, token);
    if (token !== state.sessionToken) return;

    const previous = state.grid;
    state.grid = swapTiles(previous, r1, c1, r2, c2);
    const matches = findWordMatches(state.grid, state.currentPack.words);
    const power = swapPower(state.grid, { r: r1, c: c1 }, { r: r2, c: c2 });
    if (matches.length || power) {
        renderGrid();
        await resolveMatchLoop(matches, power, token);
    } else if (state.allowFreeMove) {
        renderGrid();
        setMascotMood('look', '좋아요! 옆 글자도 바꿔 볼까요?');
    } else {
        state.grid = previous;
        sound.playReject();
        renderGrid();
        for (const [r, c] of [[r1, c1], [r2, c2]]) {
            document.querySelector(`[data-r="${r}"][data-c="${c}"]`).classList.add('tile-shake');
        }
        setMascotMood('look', '아쉽다! 단어가 되는 글자를 찾아봐요.');
        await delay(220, token);
    }
    if (token !== state.sessionToken) return;
    setBoardBusy(false);
    if (state.finishAfterMove && state.timeLeft <= 0) return endGame(true);
    if (state.isBoss && state.bossHits === BOSS_GOAL) return endGame();
    state.finishAfterMove = false;
    resetIdleHintTimer();
}

function noteProgress(matches, chainLevel) {
    const directWords = chainLevel === 1 ? matches.map(m => m.wordObj.en) : [];
    if (state.isBoss) state.bossHits = bossHit(state.bossHits, directWords);
    const award = state.isBoss && state.bossHits === BOSS_GOAL ? state.library.crowns
        : state.seasonal && state.missions > 0 ? state.library.stamps : null;
    const awardId = state.seasonal ? setInfo(state.currentPack).id : state.currentPack.id;
    if (award && !award.includes(awardId)) {
        award.push(awardId);
        if (!saveLibrary(state.library)) state.progressSaved = false;
    }
    const { progress, unlocked } = recordProgress(state.progress, directWords, state.currentPack, state.combo, state.isFever);
    if (!directWords.length && !unlocked.length) return;
    state.progress = progress;
    state.newBadges.push(...unlocked);
    state.progressSaved = saveProgress(progress) && state.progressSaved;
}

function cheer(round, first, level) {
    const item = ITEMS[round.spawnSpecial?.type];
    const word = first ? first.en + ' · ' + first.ko : round.blast.combo;
    const mood = state.isFever ? 'fever' : level >= 3 ? 'spin' : state.combo >= 7 ? 'crown' : 'cheer';
    let text = word;
    if (state.isBoss && first && level === 1) text = word + ' · 👑 ' + state.bossHits + '번째 성공!';
    else if (state.seasonal && round.newTargets && state.missions === 1) text = '🎉 행사 도장과 자석을 받았어요!';
    else if (round.newTargets) text = '🎁 미션 성공! 자석을 받았어요. 🧲 +1';
    else if (round.startFever) text = '🔥 피버 시작! 10초 동안 점수 두 배!';
    else if (level > 1) text = level + '연쇄! ' + word;
    else if (round.blast.combo) text = round.blast.combo + '! +' + round.gainedScore + '점';
    else if (item) text += '　' + item.icon + ' ' + item.name + ' 획득!';
    else text += '　' + comboPraise(state.combo);
    setMascotMood(mood, text, 2100);
}

async function resolveMatchLoop(matches, power, token) {
    for (let level = 1; matches.length || power; level++) {
        if (level > 20) {
            // 반복 철자 단어장도 자동 연쇄를 무한 반복하지 않는다.
            state.grid = remixBoard(state.grid, boardOptions(), Math.random);
            renderGrid(true);
            showToast('긴 연쇄를 마치고 새 보드로 섞었어요!');
            return;
        }
        const round = resolveRound(state, matches, level, power, Math.random);
        if (state.isFever) {
            state.feverWords += matches.length;
            state.feverBonus += Math.floor(round.gainedScore / 2);
        }
        Object.assign(state, round.updates);
        if (round.startFever) {
            state.isFever = true;
            state.feverRemainMs = FEVER_MS;
            state.feverWords = state.feverBonus = 0;
            sound.playEvent('fever');
        }
        noteProgress(matches, level);
        updateHUD();
        updateFeverUI();
        const first = matches[0]?.wordObj;
        cheer(round, first, level);
        sound.playPang(level + Math.min(4, Math.floor(state.combo / 3)));
        if (round.blast.hasSpecial) sound.playEvent('blast');
        if (first && level === 1) sound.speakWord(first.en);
        playBlast(matches, round, state.combo, level);
        for (const idx of round.clearedTargetIndices) {
            const match = matches.find(m => m.wordObj.en === state.targets[idx].en);
            flyToCard(match, idx);
        }
        clearTimeout(state.pangBannerTimerId);
        state.pangBannerTimerId = setTimeout(clearEffects, 720);
        await delay(295, token);
        if (token !== state.sessionToken) return;
        state.grid = round.grid;
        renderGrid(true);
        renderTargetCards(round.clearedTargetIndices);
        sound.playEvent(round.newTargets ? 'treasure' : 'land');
        await delay(round.newTargets ? 590 : 235, token);
        if (token !== state.sessionToken) return;
        if (round.newTargets) {
            state.targets = round.newTargets;
            state.doneTargets = [];
            state.activeListenIdx = -1;
            renderTargetCards([0, 1, 2]);
        }
        power = null;
        matches = findWordMatches(state.grid, state.currentPack.words);
    }
    ensurePlayable();
}

export function ensurePlayable() {
    if (!state.isPlaying || state.allowFreeMove || !isStuck(state.grid, state.currentPack.words)) return;
    showToast('✨ 새 단어가 보이도록 글자만 섞었어요!');
    sound.playShuffle();
    state.selectedCell = null;
    state.grid = remixBoard(state.grid, boardOptions(), Math.random);
    renderGrid(true);
}

export function useMagnet() {
    if (state.isAnimating || state.isPaused || !state.isPlaying) return;
    if (!state.magnets) {
        setMascotMood('look', '목표 3개를 모으면 자석을 받아요!', 2200);
        return;
    }
    const targets = activeTargets(state);
    const grid = magnetBoard(state.grid, state.currentPack.words, targets, Math.random);
    if (!grid) {
        showToast('지금은 모을 자리가 없어요. 섞은 뒤 다시 눌러요!');
        return;
    }
    state.magnets--;
    state.grid = grid;
    state.selectedCell = null;
    renderGrid();
    renderTargetCards();
    sound.playEvent('treasure');
    showSwapHint(true);
    setMascotMood('cheer', '🧲 글자를 모았어요! 반짝이는 두 칸을 바꿔요.', 2400);
    resetIdleHintTimer();
}

export function showSwapHint(isAuto = false) {
    if (!state.isPlaying || state.isPaused || state.isAnimating) return;
    clearBoardHighlights();
    const hints = findOneSwapHints(state.grid, state.currentPack.words, activeTargets(state));
    if (hints.length === 0) {
        if (!isAuto) {
            showToast('💡 바로 맞는 짝이 없어요. 섞기를 눌러요!');
        }
        return;
    }
    state.selectedCell = null;
    updateSelectionVisuals();
    const best = hints[0];
    const el1 = document.querySelector(`[data-r="${best.r1}"][data-c="${best.c1}"]`);
    const el2 = document.querySelector(`[data-r="${best.r2}"][data-c="${best.c2}"]`);
    [el1, el2].forEach((el) => {
        if (!el) return;
        el.classList.add('tile-hint');
        const badge = document.createElement('span');
        badge.className = 'tile-hint-badge';
        badge.textContent = best.r1 === best.r2 ? '⇄' : '⇅';
        el.appendChild(badge);
    });
    if (!isAuto) sound.playHint();
    setMascotMood('hint', '🔎 반짝이는 두 칸을 바꿔 보세요!', 2400);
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
    state.grid = remixBoard(state.grid, boardOptions(), Math.random);
    renderGrid(true);
    setMascotMood('cheer', '🔀 아이템은 그대로, 글자를 섞었어요!', 1700);
    resetIdleHintTimer();
}

function stopTimers() {
    if (state.timerIntervalId) { clearInterval(state.timerIntervalId); state.timerIntervalId = null; }
    if (state.comboIntervalId) { clearInterval(state.comboIntervalId); state.comboIntervalId = null; }
    clearEffects();
    clearParticles();
    if (state.idleHintTimerId) { clearTimeout(state.idleHintTimerId); state.idleHintTimerId = null; }
    if (state.pangBannerTimerId) { clearTimeout(state.pangBannerTimerId); state.pangBannerTimerId = null; }
    if (state.mascotResetTimerId) { clearTimeout(state.mascotResetTimerId); state.mascotResetTimerId = null; }
}

function startTimers() {
    stopTimers();

    if (state.timeLimit > 0) {
        state.timerIntervalId = setInterval(() => {
            if (!state.isPlaying || state.isPaused || state.finishAfterMove) return;
            state.timeLeft -= 1;
            if (state.timeLeft === 10) setMascotMood('last', '마지막 10초! 한 단어 더 도전해요!', 3000);
            updateHUD();
            if (state.timeLeft <= 5 && state.timeLeft > 0) {
                sound.playTick();
            }
            if (state.timeLeft <= 0) {
                if (state.isAnimating) state.finishAfterMove = true;
                else endGame(true);
            }
        }, 1000);
    }

    state.comboIntervalId = setInterval(() => {
        if (!state.isPlaying || state.isPaused || state.isAnimating) return;
        if (state.isFever) {
            state.feverRemainMs -= 100;
            if (state.feverRemainMs <= 0) {
                state.isFever = false;
                state.feverGauge = 0;
                setMascotMood('cheer', '피버 종료! ' + state.feverWords + '단어 · 보너스 +' + state.feverBonus + '점', 2500);
            }
            updateFeverUI();
        }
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
    setBoardBusy(false);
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
    state.bossHits = 0;
    state.isBoss = Boolean(bossGroup(state.currentPack.id));
    state.seasonal = setInfo(state.currentPack)?.category === '계절 행사';
    state.timeLeft = state.timeLimit;

    state.doneTargets = [];
    state.missions = state.magnets = 0;
    state.newBadges = [];
    state.finishAfterMove = false;
    state.feverBonus = state.feverWords = 0;
    state.targets = drawTargets(state.currentPack.words, Math.random);
    try {
        state.grid = initBoard(boardOptions(), Math.random);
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
    startTimers();
    const [, title] = missionTheme(state.currentPack);
    const greeting = state.isBoss ? '👑 단어를 직접 ' + BOSS_GOAL + '번 만들면 보스를 이겨요!'
        : state.seasonal ? '목표 3개를 모아 행사 도장을 받아요!'
        : state.grid.length > 6 ? '긴 단어 도전! 한 줄에 단어를 완성해요.'
        : title + '! 목표 카드를 눌러 발음을 들어요.';
    setMascotMood('hello', greeting, 3200);
    resetIdleHintTimer();
}

function stopGame() {
    state.sessionToken += 1;
    state.isPlaying = false;
    document.body.classList.remove('fever-on');
    state.isPaused = false;
    setBoardBusy(false);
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

export function endGame(timedOut = false) {
    if (!state.isPlaying) return;
    const bonus = timedOut ? finalItemBonus(state.grid) : 0;
    state.score += bonus;
    stopGame();
    sound.playGameOver();
    const best = state.score > state.bestScore;
    if (best) state.bestScore = state.score;
    syncHomePackUI();
    const { stars, badge } = resultBadge(state.score, state.totalClearedCount);
    if ($('result-stars')) $('result-stars').textContent = stars;
    if ($('res-title-badge')) $('res-title-badge').textContent = badge;
    if ($('res-score')) $('res-score').textContent = state.score.toLocaleString();
    if ($('res-words')) $('res-words').textContent = `${state.totalClearedCount}개`;
    if ($('res-max-combo')) $('res-max-combo').textContent = `${state.maxCombo}콤보`;

    renderReviewLists();
    renderAwards(bonus, best);
    showScreen('result');
    if (best && !saveBestScore(state.bestScore)) showToast('저장 공간을 확인해 주세요. 최고 점수를 저장하지 못했어요.');

    // 축하 폭죽
    const shell = $('app-shell');
    if (shell) {
        spawnBurst(shell.clientWidth * 0.25, 130, 18);
        spawnBurst(shell.clientWidth * 0.75, 130, 18);
    }
}
