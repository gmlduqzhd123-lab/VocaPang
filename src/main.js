import { state } from './state.js';
import { loadStorage, decodeLesson } from './data/shareCodec.js';
import { sound } from './audio/soundEngine.js';
import { initParticles } from './fx/particleCanvas.js';
import { $ } from './ui/dom.js';
import {
    syncSettingsUI, syncSoundButtonUI, syncHomePackUI, toggleReadAllTTS, showToast,
} from './ui/renderer.js';
import {
    openModal, closeAllModals, openPauseModal, openWordlistModal, openTeacherModal,
    openShareModal, copyLesson, applyCustomWordPack,
} from './ui/modals.js';
import {
    startGame, resumeGame, goHome, endGame, shuffleBoard, ensurePlayable,
    handleTileClick, handleTouchStart, handleTouchEnd, showSwapHint,
} from './game.js';

function toggleFreeMove() {
    if (state.isAnimating) return;
    state.allowFreeMove = !state.allowFreeMove;
    syncSettingsUI();
    showToast(state.allowFreeMove
        ? '🧩 무조건 교환 ON: 단어가 바로 완성되지 않아도 바뀐 자리가 유지돼요!'
        : '⚡ 클래식 모드 ON: 영단어가 완성될 때만 위치가 바뀌어요!');
    ensurePlayable();
}

function bindBoard() {
    const board = $('game-board');
    board.addEventListener('click', event => {
        const tile = event.target.closest('.alpha-tile');
        if (tile) handleTileClick(Number(tile.dataset.r), Number(tile.dataset.c));
    });
    board.addEventListener('touchstart', event => {
        const tile = event.target.closest('.alpha-tile');
        if (tile) handleTouchStart(event, Number(tile.dataset.r), Number(tile.dataset.c));
    }, { passive: true });
    board.addEventListener('touchend', handleTouchEnd, { passive: true });
    board.addEventListener('touchcancel', () => { state.touchStart = null; });
    board.addEventListener('keydown', event => {
        const tile = event.target.closest('.alpha-tile');
        const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
        if (!step || !tile) return;
        event.preventDefault();
        const r = Number(tile.dataset.r) + step[0];
        const c = Number(tile.dataset.c) + step[1];
        board.querySelector('[data-r="' + r + '"][data-c="' + c + '"]')?.focus();
    });
}

function closeDialog() {
    if (state.isPaused) resumeGame();
    else if (!$('modal-share').classList.contains('hidden')) openModal('modal-teacher');
    else closeAllModals();
}

function bindDialogs() {
    for (const modal of document.querySelectorAll('[role="dialog"]')) {
        modal.addEventListener('click', event => {
            if (event.target === modal && modal.id !== 'modal-pause') closeDialog();
        });
    }
    window.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeDialog();
        } else if (event.key.toLowerCase() === 'p' && state.isPlaying && !event.repeat &&
            !event.ctrlKey && !event.metaKey && !event.altKey && !state.pausedByWordlist) {
            if (state.isPaused) resumeGame();
            else openPauseModal();
        }
    });
}

function bindEvents() {
    bindBoard();
    bindDialogs();
    for (const btn of document.querySelectorAll('.mode-btn, .time-btn')) {
        btn.addEventListener('click', () => {
            sound.playPop();
            if (btn.dataset.mode) state.mode = btn.dataset.mode;
            else state.timeLimit = Number(btn.dataset.time);
            syncSettingsUI();
        });
    }
    function click(id, action, pop = true) {
        $('btn-' + id).addEventListener('click', () => {
            if (pop) sound.playPop();
            action();
        });
    }
    click('home-freemove', toggleFreeMove);
    click('toggle-freemove', toggleFreeMove);
    click('start-game', startGame);
    click('open-teacher', openTeacherModal);
    click('open-briefing', () => openModal('modal-briefing'));
    click('home-from-game', goHome);
    click('sound-toggle', () => {
        const mode = sound.cycleMode();
        syncSoundButtonUI();
        showToast({
            normal: '🔊 표준 발음 & 효과음 ON',
            slow: '🐢 저학년용 느린 원어민 발음(0.65배속) ON',
            mute: '🔇 모든 소리 음소거',
        }[mode]);
    }, false);
    click('pause-game', openPauseModal);
    click('finish-early', endGame);
    click('hint', showSwapHint, false);
    click('shuffle', shuffleBoard, false);
    click('wordlist', openWordlistModal);
    click('play-all-tts', toggleReadAllTTS, false);
    click('replay', startGame);
    click('result-home', goHome);
    click('resume-game', resumeGame);
    click('pause-home', goHome);
    for (const id of ['close-wordlist', 'close-teacher', 'close-briefing', 'close-share', 'back-teacher']) {
        click(id, closeDialog, false);
    }
    click('apply-pack', applyCustomWordPack, false);
    click('copy-pack', () => copyLesson(false), false);
    click('reset-pack', () => applyCustomWordPack(true));
    click('share', openShareModal);
    click('copy-link', () => copyLesson(true), false);
}

function loadLesson() {
    if (!location.hash.startsWith('#lesson=')) return;
    try {
        const lesson = decodeLesson(location.hash.slice('#lesson='.length));
        goHome();
        Object.assign(state, lesson);
        syncHomePackUI();
        syncSettingsUI();
        showToast('공유받은 수업을 열었어요. 이 기기의 기존 단어장은 그대로예요.');
    } catch {
        showToast('수업 링크를 읽을 수 없어요. 선생님에게 새 링크를 받아 주세요.');
    }
}

Object.assign(state, loadStorage());
syncHomePackUI();
syncSettingsUI();
syncSoundButtonUI();
initParticles();
bindEvents();
loadLesson();
window.addEventListener('hashchange', loadLesson);
