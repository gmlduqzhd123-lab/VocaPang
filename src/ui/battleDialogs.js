import { state } from '../state.js';
import { $, escapeText } from './dom.js';
import { openModal } from './modals.js';
import { packSummary } from './renderer.js';
import { portrait } from './friends.js';
import { RIVALS, MODES } from '../core/battleEngine.js';
import { POWERS, duration, offensive, unavailable } from '../core/battleItems.js';

const modeName = { easy: '스펠링', quiz: '퀴즈', listen: '듣기' };
const sheet = () => $('modal-duel').querySelector('.duel-sheet');

function panel(view, title, body, link = '') {
    $('modal-duel').dataset.view = view;
    sheet().innerHTML = `<header><h3>${title}</h3>${link}<button type="button" data-act="dismiss" aria-label="닫기">✕</button></header>${body}`;
    openModal('modal-duel');
    sheet().scrollTop = 0;
}

function choices(key, list, value) {
    return list.map(([id, label]) =>
        `<button type="button" data-${key}="${id}" aria-pressed="${id === value}">${label}</button>`).join('');
}

export function showLobby(config, league) {
    const { mode, rival, strength, turns } = config;
    const selected = RIVALS[rival];
    const options = Object.entries(MODES).map(([id, [icon, name]]) => [id, '<span>' + icon + '</span>' + name]);
    const players = RIVALS.map((r, i) => [i, `${portrait(i, 'pick' + i)}
        <b>${r.name}</b><small>${r.level}</small>${league.wins[i] ? '<em>★</em>' : ''}`]);
    const race = mode === 'score' || mode === 'attack';
    const details = race ? (state.timeLimit || 90) + '초 · ' + (state.allowFreeMove ? '무조건 교환' : '완성 시만') :
        (mode === 'speed' ? '5문제' : '교대 진행') + ' · 한 번에 완성';
    panel('lobby', 'AI 대결', `
        <div class="duel-pack">📚 <strong>${escapeText(packSummary(state.currentPack).label)}</strong> · ${modeName[state.mode]} · ${details}</div>
        <div class="duel-options" role="group" aria-label="대결 종류">${choices('match', options, mode)}</div>
        <p class="duel-explain">${MODES[mode][2]}</p>
        ${mode === 'team' ? `<label class="turns">참여 인원
            <input type="range" min="10" max="30" value="${turns}" id="team-turns"><output id="team-count">${turns}명</output>
        </label>` : ''}
        ${mode === 'attack' ? `<div class="strength">공격 강도 ${choices('strength', [['off', '끄기'], ['mild', '약하게'], ['normal', '보통']], strength)}</div>` : ''}
        <h4>대결 상대 <span>누구에게나 도전할 수 있어요</span></h4>
        <div class="duel-rivals" role="group" aria-label="AI 상대">${choices('rival', players, rival)}</div>
        <div class="duel-detail"><b>${selected.name}</b> · ${selected.range.join('~')}초마다 교환<br>${selected.style}</div>
        <button type="button" class="jelly-action duel-start" data-act="start">${mode === 'team' ? '우리 반 도전!' : '대결 시작'}</button>
        <p class="duel-tip">${race && !state.timeLimit ? '연습을 골라도 점수전과 공격전은 90초 동안 진행해요.' : '단어장과 학습 모드는 홈에서 바꿀 수 있어요.'}</p>`,
    '<button type="button" class="league-link" data-act="league">🏆 리그</button>');
}

export function showLeague(league) {
    const earned = league.wins.filter(Boolean).length;
    const rows = RIVALS.map((r, i) => `
        <div class="league-row">
            ${portrait(i, 'rank' + i, league.wins[i] ? 'star' : 'happy')}
            <div><b>${r.name}</b> · ${league.wins[i]}승<small>${r.prize} ${r.gift}</small></div>
            <button type="button" data-equip="${i}" aria-pressed="${league.outfit === i}" ${league.wins[i] ? '' : 'disabled'}>
                ${league.wins[i] ? league.outfit === i ? '해제' : '장착' : '🔒'}</button>
            <button type="button" data-challenge="${i}">도전</button>
        </div>`).join('');
    const records = league.records.map(r => `<li>
        <span>${new Date(r.date).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span>
        <span>${MODES[r.mode][1]} · ${RIVALS[r.rival].name}</span>
        <strong>${r.mine.toLocaleString()} ∶ ${r.theirs.toLocaleString()}</strong>
        <span>${r.won ? '🏆 승리' : '재도전'}</span>
        <small>직접 ${r.words}단어</small></li>`).join('');
    panel('league', '🏆 나의 리그', `
        <div class="league-summary">${portrait(0, 'leagueMe', 'happy', RIVALS[league.outfit]?.prize)}
        <div><b>${earned === 5 ? '보카팡 챔피언!' : '트로피 ' + earned + ' / 5개'}</b>
        <p>${league.games}전 · ${league.wins.reduce((a,b) => a + b, 0)}승 · 승리하면 꾸미기 선물!</p></div></div>
        ${rows}
        <h4>최근 대결 <span>이 기기의 최근 12경기</span></h4>
        <ol class="league-list">${records || '<li>첫 대결을 시작해 보세요.</li>'}</ol>
        <button type="button" class="duel-back" data-act="lobby">대결 설정으로 돌아가기</button>`);
}

export function showItemMenu(match) {
    const [p, ai] = match.sides;
    const group = attack => Object.entries(POWERS).filter(([id]) => offensive(id) === attack).map(([id, [icon, name, desc]]) => {
        const why = unavailable(p, ai, id, match.strength);
        const time = duration(id, match.strength) / 1000;
        const info = id === 'bolt' && match.strength === 'mild' ? '상대 콤보 시간 25% 감소' : desc;
        return `<button type="button" data-power="${id}" ${why ? 'disabled' : ''}>
            <span>${icon}</span><b>${name}</b><small>${why && p.energy >= 100 ? why : info + (time ? ' · ' + time + '초' : '')}</small></button>`;
    }).join('');
    panel('items', '⚡ 아이템 선택', `
        <p class="duel-tip">에너지 ${p.energy}% · 100%가 되면 하나를 써요. 고르는 동안 양쪽 모두 멈춰요.</p>
        <h4>공격 <span>${match.strength === 'off' ? '공격 끄기' : '연속 공격 보호 적용'}</span></h4>
        <div class="power-list">${group(true)}</div><h4>방어와 회복</h4>
        <div class="power-list">${group(false)}</div>
        <button type="button" class="duel-back" data-act="dismiss">게임 계속하기</button>`);
}

export function showDuelPause() {
    panel('pause', '⏸ 선생님 주목!', `
        <p class="duel-explain">AI와 내 시간이 모두 멈췄어요. 중간에 끝낸 대결은 승패 기록에 남지 않아요.</p>
        <button type="button" class="jelly-action duel-start" data-act="dismiss">계속하기</button>
        <div class="exit-actions"><button type="button" data-act="stop">여기까지 복습</button>
            <button type="button" data-act="home">🏠 홈으로</button></div>`);
}

export function showResult(m, league, missed, saved, firstWin) {
    const ai = RIVALS[m.rival];
    const won = m.winner === 0;
    const ended = m.winner !== null;
    const title = m.practice && m.last ? '복습 완료!' : !ended ? '여기까지 복습!' : won ? (m.mode === 'team' ? '우리 반 승리!' : '멋진 승리!') : '한 번 더 도전해요!';
    const me = m.mode === 'team' ? '우리 반' : '나';
    const chips = (words, label) => words.length ? `<h4>${label}</h4><div class="duel-words">${words.map(w =>
        `<button type="button" data-word="${w.en}">${escapeText(w.emoji)} <b>${w.en}</b> ${escapeText(w.ko)}</button>`).join('')}</div>` : '';
    const learned = m.pack.words.filter(w => m.found[0].includes(w.en));
    const units = m.mode === 'team' ? '피해량' : m.mode === 'speed' ? '별' : '점수';
    return `<div class="result-match">
        <div class="result-faces">${portrait(0, 'rMe', won ? 'win' : 'happy', RIVALS[league.outfit]?.prize)}
        <span>VS</span>${portrait(m.rival, 'rAi', won ? 'clap' : ended ? 'win' : 'happy')}</div>
        <h2>${title}</h2>
        <p>${ended ? won ? '정말 잘했어! 다음에 또 만나!' : '좋은 경기였어! 다시 해 보자!' : '오늘 찾은 단어를 다시 들어 봐요.'}</p>
        ${m.practice ? '' : `<div class="result-points"><div>${me}<strong>${m.points[0].toLocaleString()}</strong></div>
            <b>${units}</b><div>${ai.name}<strong>${m.points[1].toLocaleString()}</strong></div></div>`}
        <p>직접 완성 ${learned.length}단어 · 새 스티커 ${m.newWords}개${m.sides ? ' · 최고 ' + m.sides[0].maxCombo + '콤보' : ''}</p>
        ${m.sudden && ended ? '<p>마지막 한 단어로 승부를 결정했어요.</p>' : ''}
        ${firstWin ? '<p class="unlock">🏆 ' + ai.prize + ' ' + ai.gift + ' 획득! 리그에서 장착해요.</p>' : ''}
        ${saved ? '' : '<p>저장이 차단되어 일부 기록은 이번 화면에서만 유지돼요.</p>'}
        <div class="replay-actions">
            <button type="button" data-act="replay">↻ ${m.practice ? '다시 연습' : '다시 대결'}</button>
            <button type="button" data-act="next-rival">다음 상대 ›</button>
            <button type="button" data-act="league">🏆 리그</button>
            <button type="button" data-act="home">🏠 홈으로</button>
        </div></div><div class="result-study">
        ${chips(missed, '💡 AI만 완성한 단어')}
        ${missed.length ? '<button type="button" class="duel-back" data-act="practice">이 단어만 다시 연습</button>' : ''}
        ${chips(learned, '📒 내가 직접 맞힌 단어')}
        ${!missed.length && !learned.length ? '<p>완성한 단어가 생기면 여기서 발음을 들을 수 있어요.</p>' : ''}
    </div>`;
}
