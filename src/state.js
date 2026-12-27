import { WORD_PRESETS } from './data/presets.js';

export const ROWS = 6;
export const COLS = 6;
export const COMBO_WINDOW_MS = 8000;

export const state = {
    currentPack: WORD_PRESETS[0],
    bestScore: 0,
    library: null,
    bossHits: 0,
    isBoss: false,
    seasonal: false,

    mode: 'easy',               // 'easy' | 'quiz' | 'listen'
    swapScope: 'adjacent',      // 상하좌우 인접 스왑 고정
    allowFreeMove: true,        // true: 단어가 당장 완성되지 않아도 바뀐 위치 유지
    timeLimit: 90,              // 60 | 90 | 120 | 0(무제한)
    timeLeft: 90,

    grid: [],                   // 6×6 기본, 긴 단어는 최대 10×10
    selectedCell: null,
    doneTargets: [],
    missions: 0,
    magnets: 0,
    progress: { words: {}, badges: [] },
    newBadges: [],
    progressSaved: true,
    targets: [],                // 현재 상단 목표 단어 3종
    activeListenIdx: -1,

    score: 0,
    combo: 0,
    maxCombo: 0,
    comboRemainMs: 0,
    feverGauge: 0,
    isFever: false,
    feverWords: 0,
    feverBonus: 0,
    finishAfterMove: false,
    clearedWordsMap: {},        // { WORD: { wordObj, count } }
    totalClearedCount: 0,

    isPlaying: false,
    isPaused: false,
    pausedByWordlist: false,
    isAnimating: false,

    timerIntervalId: null,
    comboIntervalId: null,
    feverRemainMs: 0,
    idleHintTimerId: null,
    toastTimerId: null,
    pangBannerTimerId: null,
    mascotResetTimerId: null,
    sessionToken: 0,

    isReadingAll: false,
    readAllToken: 0,
    touchStart: null
};
