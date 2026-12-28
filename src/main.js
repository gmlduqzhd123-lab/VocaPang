import { bindBattle, closeDuelDialog } from './battle.js';
import { setInfo } from './data/presets.js';
import { bossPack } from './core/library.js';
import { openLibrary, bindLibrary } from './ui/library.js';
import { loadLibrary, rememberPack } from './data/libraryStore.js';
import { loadProgress } from './data/progress.js';
import { openCollection } from './ui/collection.js';
import { state } from './state.js';
import { loadStorage, decodeLesson } from './data/shareCodec.js';
import { sound } from './audio/soundEngine.js';
import { initParticles } from './fx/particleCanvas.js';
import { $ } from './ui/dom.js';
import { bindFullscreen } from './ui/fullscreen.js';
import {
    syncSettingsUI, syncSoundButtonUI, syncHomePackUI, toggleReadAllTTS, showToast,
} from './ui/renderer.js';
import {
    openModal, closeAllModals, openPauseModal, openWordlistModal, returnFromShare,
    openShareModal, copyLesson, applyCustomWordPack, applyPack,
} from './ui/modals.js';
import {
    startGame, resumeGame, goHome, endGame, shuffleBoard, useMagnet, ensurePlayable,
    handleTileClick, handleTouchStart, handleTouchEnd, showSwapHint,
} from './game.js';

function toggleFreeMove() {
    if (state.isAnimating) return;
    state.allowFreeMove = !state.allowFreeMove;
    syncSettingsUI();
    showToast(state.allowFreeMove
        ? '🧩 바로 옆 글자를 자유롭게 바꿔요!'
        : '⚡ 단어 완성이나 아이템 조합이 될 때만 바꿔요!');
    ensurePlayable();
}

function bindBoard() {
    const board = $('game-board');
    board.addEventListener('click', event => {
        const tile = event.target.closest('.alpha-tile');
        if (tile) handleTileClick(Number(tile.dataset.r), Number(tile.dataset.c));
    });
    board.addEventListener('animationend', event => {
        if (event.animationName === 'tileDrop') event.target.classList.remove('tile-drop');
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
    if (closeDuelDialog()) return;
    if (state.isPaused) resumeGame();
    else if (!$('modal-book').classList.contains('hidden')) { sound.stopSpeech(); closeAllModals(); }
    else if (!$('modal-share').classList.contains('hidden')) returnFromShare();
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
    bindFullscreen(document, showToast);
    bindBoard();
    bindDialogs();
    bindBattle();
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
    click('magnet', useMagnet);
    click('collection', openCollection);
    click('result-book', openCollection);
    click('close-book', closeDialog);
    click('open-teacher', openLibrary);
    bindLibrary();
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
    click('next-boss', () => {
        const info = setInfo(state.currentPack);
        if (!info?.grade) return;
        applyPack(bossPack(info.grade, Math.ceil(info.unit / 3), Math.random, state.progress.words));
        startGame();
    });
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
state.progress = loadProgress();
state.library = loadLibrary();
// 도서관 도입 전 마지막으로 저장된 맞춤 단어장도 보관한다.
if (state.currentPack.id === 'custom' && !state.library.mine.some(p => p.title === state.currentPack.title)) {
    rememberPack(state.library, state.currentPack);
}
syncHomePackUI();
syncSettingsUI();
syncSoundButtonUI();
initParticles();
bindEvents();
loadLesson();
window.addEventListener('hashchange', loadLesson);

// 설치한 앱이 인터넷 없이도 열리도록, 지금 화면이 쓰는 파일을 서비스 워커에 알려 준다. 개발 서버에서는 쓰지 않는다.
if ('serviceWorker' in navigator && !import.meta.env?.DEV) {
    window.addEventListener('load', async () => {
        try {
            await navigator.serviceWorker.register('./sw.js');
            const { active } = await navigator.serviceWorker.ready;
            await document.fonts.ready;
            // 게임 화면에서 처음 쓰는 글꼴은 아직 받지 않았으므로 스타일시트에서 주소를 찾는다.
            const fonts = Array.from(document.styleSheets)
                .filter(sheet => sheet.href?.startsWith(location.origin))
                .flatMap(sheet => Array.from(sheet.cssRules, rule => rule instanceof CSSFontFaceRule
                    && new URL(rule.style.getPropertyValue('src').match(/url\("?([^")]+)/)[1], sheet.href).href))
                .filter(Boolean);
            const urls = [
                ...fonts,
                ...performance.getEntriesByType('resource').map(entry => entry.name),
                ...Array.from(document.querySelectorAll('picture source, picture img'), el => new URL(el.srcset || el.src, location.href).href),
            ];
            active.postMessage({ urls: [...new Set(urls)] });
        } catch {
            // 등록할 수 없는 환경에서도 게임은 그대로 진행한다.
        }
    });
}
