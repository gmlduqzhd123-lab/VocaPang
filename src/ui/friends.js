// 보카팡 대결용 캐릭터. 같은 눈과 입 모양을 공유해 작은 화면에서도 표정을 알아볼 수 있다.
const faces = [
    ['#fffaa4', '#ffbb1a', '#ec8419',
        '<path fill="#ffc128" d="M42 33Q22 14 48 21Q51 1 61 19Q75 6 66 33"/>',
        '<path fill="#ff8219" d="M40 69Q50 58 60 69Q50 80 40 69"/>'],
    ['#fff', '#ffe1f1', '#df92b3',
        '<g fill="#fff5fa" stroke="#e99bb5" stroke-width="2"><rect x="19" y="3" width="22" height="52" rx="13" transform="rotate(-12 30 27)"/><rect x="59" y="3" width="22" height="52" rx="13" transform="rotate(12 70 27)"/></g><path d="M27 14l4 16M73 14l-4 16" stroke="#ffafc7" stroke-width="9" stroke-linecap="round"/>',
        '<path fill="#fc6f98" d="M45 64Q50 61 55 64L50 69Z"/>'],
    ['#fff', '#e4eeff', '#a5badd',
        '<g fill="#293056"><circle cx="21" cy="30" r="17"/><circle cx="79" cy="30" r="17"/></g>',
        '<g fill="#303451"><ellipse cx="30" cy="58" rx="14" ry="16" transform="rotate(32 30 58)"/><ellipse cx="70" cy="58" rx="14" ry="16" transform="rotate(-32 70 58)"/><ellipse cx="50" cy="66" rx="5" ry="3"/></g>'],
    ['#ffd27a', '#ff781a', '#ce470e',
        '<path fill="#fa8128" stroke="#dc531c" stroke-width="2" d="M10 44Q1 6 10 8L42 29H58L90 8Q99 6 90 44Z"/><path fill="#ffc7ad" d="M14 36L12 18L30 33M86 36L88 18L70 33"/>',
        '<path d="M7 58Q33 58 50 72Q67 58 93 58Q92 90 50 91Q8 90 7 58" fill="#fff5dc"/><ellipse fill="#502335" cx="50" cy="66" rx="6" ry="4"/>'],
    ['#abfff1', '#34d5ba', '#14928b',
        '<path fill="#5dc7ee" d="M24 57L1 46L10 66L2 75L29 78M76 57L99 46L90 66L98 75L71 78"/><path fill="#ffdb55" stroke="#ed9218" stroke-width="2" d="M16 37L14 8Q29 16 34 30M84 37L86 8Q71 16 66 30"/><path fill="#118ca3" d="M40 34L37 13L48 19L58 5L61 35"/>',
        '<ellipse cx="50" cy="71" rx="26" ry="18" fill="#fff5b6"/><path stroke="#3e724e" stroke-width="3" stroke-linecap="round" d="M42 65l1 2M58 65l-1 2"/>'],
];

export function portrait(index, key, mood = 'happy', prize = '') {
    const [light, base, edge, ears, markings] = faces[index];
    const delighted = ['jump', 'win', 'clap'].includes(mood);
    const shocked = ['sweat', 'shock'].includes(mood);
    const eye = delighted ? '<path d="M-6 2Q0-9 6 2" stroke="#36203f" stroke-width="4" fill="none" stroke-linecap="round"/>'
        : mood === 'star' ? '<path fill="#ffc81a" stroke="#b75117" d="M0-10L3-3L10-2L5 3L6 10L0 6L-7 10L-5 3L-10-2L-3-3Z"/>'
        : '<ellipse rx="6" ry="8" fill="#30203c"/><circle cx="-2" cy="-3.5" r="2.4" fill="white"/>';
    const sticker = prize || ({ sweat: '💧', shock: '❗', jump: '✨', win: '👑', clap: '👏', wave: '👋' })[mood] || '';
    const wear = ['🌱', '🎀', '🎩', '👓', '👑'].indexOf(prize);
    return `<span class="portrait mood-${mood} wear-${wear}" aria-hidden="true">
        <svg viewBox="0 0 100 100">
            <defs><radialGradient id="${key}" cx="42%" cy="26%" r="80%">
                <stop stop-color="${light}"/><stop offset=".77" stop-color="${base}"/><stop offset="1" stop-color="${edge}"/>
            </radialGradient></defs>
            ${ears}
            <path d="M7 60C7 37 24 23 50 23S93 38 93 60Q94 91 50 92Q6 91 7 60" fill="url(#${key})" stroke="${edge}" stroke-width="1.8"/>
            ${markings}
            <g fill="#ff8199" opacity=".75"><ellipse cx="21" cy="69" rx="8" ry="4"/><ellipse cx="79" cy="69" rx="8" ry="4"/></g>
            <g transform="translate(31 56)">${eye}</g><g transform="translate(69 56)">${eye}</g>
            ${shocked ? '<ellipse cx="50" cy="76" rx="4" ry="6" fill="#5c1734"/>' :
        '<path d="M43 72Q50 77 57 72Q50 88 43 72Z" fill="#f26079" stroke="#612539" stroke-width="2" stroke-linejoin="round"/>'}
            <path d="M23 39Q29 32 38 32" fill="none" stroke="#fff" opacity=".66" stroke-width="4" stroke-linecap="round"/>
        </svg><i>${sticker}</i>
    </span>`;
}
