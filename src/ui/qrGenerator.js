import qrcode from '../vendor/qrcode.js';

// URL은 UTF-8 단어장을 담은 ASCII 주소다. 등급 M, 버전 40의 바이트 한도는 2331이다.
export function generateQrSvg(url) {
    if (!/^[\x21-\x7e]+$/.test(url) || url.length > 2331) {
        throw new RangeError('QR 코드에 담기에는 주소가 길어요. 링크를 복사해 주세요.');
    }
    const qr = qrcode(0, 'M');
    qr.addData(url, 'Byte');
    qr.make();
    return qr.createSvgTag({ cellSize: 1, margin: 4, scalable: true, title: '보카팡 수업 링크' });
}
