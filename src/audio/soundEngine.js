export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.mode = 'normal'; // 'normal' | 'slow' | 'mute'
    }

    get enabled() {
        return this.mode !== 'mute';
    }

    init() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') {
                try { this.ctx.resume().catch(() => {}); } catch (e) {}
            }
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
                this.effects = this.ctx.createGain();
                this.effects.connect(this.ctx.destination);
                this.setMix();
            }
        } catch (e) {
            this.ctx = null;
            this.effects = null;
        }
    }

    setMix() {
        if (!this.effects) return;
        // 영어 발음 중에는 이미 재생 중인 폭발음도 함께 낮춘다.
        const volume = this.enabled ? (this.utterance ? .22 : .88) : 0;
        this.effects.gain.setTargetAtTime(volume, this.ctx.currentTime, .025);
    }

    playEvent(kind) {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const [start, end, length] = {
                blast: [240, 48, .28], fever: [290, 1420, .42], treasure: [680, 1760, .25],
                land: [495, 245, .072],
            }[kind];
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const envelope = this.ctx.createGain();
            osc.type = kind === 'blast' ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(start, now);
            osc.frequency.exponentialRampToValueAtTime(end, now + length);
            envelope.gain.setValueAtTime(.001, now);
            envelope.gain.linearRampToValueAtTime(kind === 'land' ? .055 : .16, now + .02);
            envelope.gain.exponentialRampToValueAtTime(.001, now + length);
            osc.connect(envelope).connect(this.effects);
            osc.start(now);
            osc.stop(now + length);
        } catch { /* 효과음이 차단되어도 퍼즐을 계속한다. */ }
    }

    cycleMode() {
        if (this.mode === 'normal') this.mode = 'slow';
        else if (this.mode === 'slow') this.mode = 'mute';
        else this.mode = 'normal';

        this.setMix();
        if (this.mode === 'mute') this.stopSpeech();
        else this.playPop();
        return this.mode;
    }

    playSelect() {
        // 말랑한 젤리 물방울 "뽀잉~" 소리
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(540, now);
            osc.frequency.exponentialRampToValueAtTime(980, now + 0.085);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.15, now + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
            osc.connect(g);
            g.connect(this.effects);
            osc.start(now);
            osc.stop(now + 0.12);
        } catch (e) {}
    }

    playPop() {
        // 귀여운 메뉴 버튼 "뽁!" 소리
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.055);
            g.gain.setValueAtTime(0.1, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
            osc.connect(g);
            g.connect(this.effects);
            osc.start(now);
            osc.stop(now + 0.08);
        } catch (e) {}
    }

    playSwap() {
        // 통통 튀는 2음절 "뿅-뽁!" 스왑 소리
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const notes = [
                { t: 0, f1: 440, f2: 680, dur: 0.075 },
                { t: 0.065, f1: 620, f2: 920, dur: 0.085 }
            ];
            notes.forEach((n) => {
                const osc = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(n.f1, now + n.t);
                osc.frequency.exponentialRampToValueAtTime(n.f2, now + n.t + n.dur);
                g.gain.setValueAtTime(0.13, now + n.t);
                g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur + 0.02);
                osc.connect(g);
                g.connect(this.effects);
                osc.start(now + n.t);
                osc.stop(now + n.t + n.dur + 0.03);
            });
        } catch (e) {}
    }

    playReject() {
        // 귀여운 고무줄 "띠용~ 뿡!" 소리
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(420, now);
            osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
            osc.frequency.exponentialRampToValueAtTime(320, now + 0.16);
            g.gain.setValueAtTime(0.13, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
            osc.connect(g);
            g.connect(this.effects);
            osc.start(now);
            osc.stop(now + 0.2);
        } catch (e) {}
    }

    playHint() {
        // 반짝이는 2음 실로폰 "띠롱♪" 힌트 소리
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            [783.99, 1046.5].forEach((freq, i) => {
                const osc = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + i * 0.085);
                g.gain.setValueAtTime(0.13, now + i * 0.085);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.22);
                osc.connect(g);
                g.connect(this.effects);
                osc.start(now + i * 0.085);
                osc.stop(now + i * 0.085 + 0.24);
            });
        } catch (e) {}
    }

    playShuffle() {
        // 구슬 굴러가는 "쪼르르르~♪" 셔플 소리
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((freq, i) => {
                const osc = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + i * 0.042);
                g.gain.setValueAtTime(0.1, now + i * 0.042);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.042 + 0.14);
                osc.connect(g);
                g.connect(this.effects);
                osc.start(now + i * 0.042);
                osc.stop(now + i * 0.042 + 0.15);
            });
        } catch (e) {}
    }

    playPang(chainLevel = 1) {
        // 반짝이는 글로켄슈필 + 버블 팝 "뾰로롱 팡!✨" 효과음
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const pitchMult = 1 + Math.min(chainLevel - 1, 5) * 0.1;

            // 1) 귀여운 버블 팡! 어택
            const popOsc = this.ctx.createOscillator();
            const popGain = this.ctx.createGain();
            popOsc.type = 'sine';
            popOsc.frequency.setValueAtTime(340 * pitchMult, now);
            popOsc.frequency.exponentialRampToValueAtTime(980 * pitchMult, now + 0.07);
            popGain.gain.setValueAtTime(0.18, now);
            popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
            popOsc.connect(popGain);
            popGain.connect(this.effects);
            popOsc.start(now);
            popOsc.stop(now + 0.1);

            // 2) 반짝이는 오르골/글로켄슈필 아르페지오
            const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
            notes.forEach((freq, i) => {
                const osc = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                osc.type = i % 2 === 0 ? 'sine' : 'triangle';
                osc.frequency.setValueAtTime(freq * pitchMult, now + i * 0.048);
                g.gain.setValueAtTime(0.14, now + i * 0.048);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.048 + 0.28);
                osc.connect(g);
                g.connect(this.effects);
                osc.start(now + i * 0.048);
                osc.stop(now + i * 0.048 + 0.3);
            });
        } catch (e) {}
    }

    playTick() {
        // 통통 부드러운 실로폰 카운트다운 "톡!"
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(987.77, now);
            osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.05);
            g.gain.setValueAtTime(0.11, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            osc.connect(g);
            g.connect(this.effects);
            osc.start(now);
            osc.stop(now + 0.09);
        } catch (e) {}
    }

    playGameOver() {
        // 귀여운 실로폰 축하 팡파레 "도미솔도~ 띠링!🎉"
        if (!this.enabled) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const fanfare = [
                { f: 523.25, t: 0, d: 0.14 },
                { f: 659.25, t: 0.09, d: 0.14 },
                { f: 783.99, t: 0.18, d: 0.14 },
                { f: 1046.5, t: 0.28, d: 0.42 },
                { f: 1318.5, t: 0.36, d: 0.4 }
            ];
            fanfare.forEach((n) => {
                const osc = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(n.f, now + n.t);
                g.gain.setValueAtTime(0.15, now + n.t);
                g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
                osc.connect(g);
                g.connect(this.effects);
                osc.start(now + n.t);
                osc.stop(now + n.t + n.d + 0.02);
            });
        } catch (e) {}
    }

    // 취소된 발음의 지연된 이벤트가 다음 단어를 건너뛰지 않게 한다.
    speakWord(word, onEnd) {
        this.stopSpeech();
        if (!this.enabled || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
            if (onEnd) this.speechTimer = setTimeout(() => onEnd(false), 200);
            return;
        }
        const synth = window.speechSynthesis;
        const utter = new window.SpeechSynthesisUtterance(word.toLowerCase());
        this.utterance = utter;
        this.setMix();
        const finish = (spoken = false) => {
            if (this.utterance !== utter) return;
            this.utterance = null;
            this.setMix();
            clearTimeout(this.speechTimer);
            onEnd?.(spoken);
        };
        utter.onend = () => finish(true);
        utter.onerror = () => finish(false);
        utter.lang = 'en-US';
        utter.rate = this.mode === 'slow' ? 0.65 : 0.92;
        utter.pitch = 1.08;
        try {
            // 일부 브라우저는 첫 클릭 시 음성 목록이 비어 있어 매번 다시 조회한다.
            const voices = synth.getVoices();
            const voice = voices.find(v => /^en[-_]US$/i.test(v.lang) && v.localService)
                ?? voices.find(v => /^en[-_]US$/i.test(v.lang))
                ?? voices.find(v => /^en([-_]|$)/i.test(v.lang));
            if (voice) utter.voice = voice;
            this.speechTimer = setTimeout(finish, 5000);
            synth.speak(utter);
        } catch {
            finish();
        }
    }

    stopSpeech() {
        clearTimeout(this.speechTimer);
        this.utterance = null;
        this.setMix();
        try { window.speechSynthesis?.cancel(); } catch {}
    }
}

export const sound = new SoundEngine();
