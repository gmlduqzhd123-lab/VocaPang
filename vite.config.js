import { cp } from 'node:fs/promises';
import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { content, tailwindInput } from './scripts/tailwind.mjs';

export default defineConfig({
    base: './',
    css: {
        postcss: {
            plugins: [tailwindcss({ content }), autoprefixer()],
        },
    },
    build: {
        rolldownOptions: {
            input: ['index.html', 'vocapang.html', 'vocapang_game.html'],
        },
    },
    plugins: [{
        // 정적 호스팅에는 미리 생성한 파일을 쓰고, Vite에서는 최신 클래스 목록을 반영한다.
        name: 'live-tailwind',
        enforce: 'pre',
        load(id) {
            if (id.endsWith('/styles/utilities.css')) return tailwindInput;
        },
    }, {
        // 저장소 루트를 바로 게시할 때와 같은 이름으로 설치·공유 파일을 dist에 둔다.
        name: 'copy-app-files',
        apply: 'build',
        async writeBundle({ dir }) {
            for (const name of ['manifest.webmanifest', 'sw.js', 'ys-install.js', 'ys-qr.js', 'qr.svg', 'og-image.jpg', 'icons']) {
                await cp(name, dir + '/' + name, { recursive: true });
            }
        },
    }],
});
