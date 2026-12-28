// 대화상자와 다음 화면도 함께 보이도록 문서 전체에 요청한다.
export function bindFullscreen(doc, notify) {
    const root = doc.documentElement;
    const buttons = doc.querySelectorAll('[data-fullscreen]');
    const standard = root.requestFullscreen && doc.exitFullscreen && doc.fullscreenEnabled !== false;
    const webkit = !root.requestFullscreen && root.webkitRequestFullscreen && doc.webkitExitFullscreen &&
        doc.webkitFullscreenEnabled !== false;
    const isNative = () => (doc.fullscreenElement ?? doc.webkitFullscreenElement) === root;
    let useFit = !standard && !webkit;
    let fitting = false;
    let pending = false;
    let timeout;

    function sync() {
        clearTimeout(timeout);
        pending = false;
        const native = isNative();
        if (native) fitting = false;
        if (native || fitting) root.dataset.displayMode = native ? 'fullscreen' : 'fit';
        else delete root.dataset.displayMode;
        const label = native ? '전체화면 종료' : fitting ? '화면 맞춤 해제' : useFit ? '화면 맞춤' : '전체화면';
        for (const button of buttons) {
            button.title = label;
            button.setAttribute('aria-label', label);
            button.setAttribute('aria-pressed', String(native || fitting));
        }
    }

    function failed() {
        // 한 요청에서 오류 이벤트와 Promise 거절이 모두 들어올 수 있다.
        if (!pending) return;
        if (isNative()) {
            notify('기기의 뒤로 가기 또는 Esc로 전체화면을 종료해 주세요.');
        } else {
            useFit = fitting = true;
            notify('전체화면 대신 화면 크기에 맞췄어요.');
        }
        sync();
    }

    async function toggle() {
        if (pending) return;
        if (!isNative() && useFit) {
            fitting = !fitting;
            sync();
            if (fitting) notify('브라우저 안에서 화면 크기에 맞췄어요.');
            return;
        }
        pending = true;
        try {
            // WebKit의 이전 API는 Promise 없이 변경 이벤트만 보낸다.
            const exiting = isNative();
            const result = exiting
                ? (standard ? doc.exitFullscreen() : doc.webkitExitFullscreen())
                : (standard ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen());
            if (result) {
                await result;
                sync();
            } else if (pending) {
                timeout = setTimeout(() => isNative() !== exiting ? sync() : failed(), 1500);
            }
        } catch {
            failed();
        }
    }

    for (const button of buttons) button.addEventListener('click', toggle);
    for (const event of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(event, sync);
    for (const event of ['fullscreenerror', 'webkitfullscreenerror']) doc.addEventListener(event, failed);
    doc.addEventListener('keydown', event => {
        if (event.key === 'Escape' && fitting && !doc.querySelector('[role="dialog"]:not(.hidden)')) {
            fitting = false;
            sync();
        }
    });
    sync();
}
