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
    }],
});
