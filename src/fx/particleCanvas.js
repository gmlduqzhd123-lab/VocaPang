import { $ } from '../ui/dom.js';

let fxCanvas;
let framePending = false;
export function initParticles() {
    fxCanvas = $('fx-canvas');
    resizeFxCanvas();
    new ResizeObserver(resizeFxCanvas).observe($('app-shell'));
}
let fxCtx = null;
const particles = [];

export function resizeFxCanvas() {
    const shell = $('app-shell');
    if (!fxCanvas || !shell) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = shell.clientWidth || 420;
    const h = shell.clientHeight || 720;
    fxCanvas.width = w * dpr;
    fxCanvas.height = h * dpr;
    fxCtx = fxCanvas.getContext('2d');
    if (fxCtx) fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function clearParticles() {
    particles.length = 0;
}

export function spawnBurst(x, y, count = 20, combo = 0) {
    if (!fxCtx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!framePending) {
        framePending = true;
        requestAnimationFrame(animateFx);
    }
    const colors = ['#fb7185', '#fde047', '#60a5fa', '#34d399', '#c084fc', '#fb923c', '#f472b6'];
    const shapes = combo === 1 ? ['star', 'bubble'] : combo >= 7 ? ['star', 'heart'] : ['heart', 'star', 'bubble'];
    count = Math.min(count, 200 - particles.length);
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 2.0 + Math.random() * 4.4;
        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.7,
            size: 5 + Math.random() * 5.5,
            shape: shapes[Math.floor(Math.random() * shapes.length)],
            color: combo >= 7 && Math.random() < .6 ? '#ffcd33' : colors[Math.floor(Math.random() * colors.length)],
            life: 1,
            decay: 0.018 + Math.random() * 0.018,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.2
        });
    }
}

function drawHeartParticle(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s * 0.6, -s * 0.25, -s * 0.55, -s * 0.85, 0, -s * 0.32);
    ctx.bezierCurveTo(s * 0.55, -s * 0.85, s * 0.6, -s * 0.25, 0, s * 0.35);
    ctx.fill();
}

function drawStarParticle(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
        const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        if (i === 0) ctx.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
        else ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * r * 0.46, Math.sin(a2) * r * 0.46);
    }
    ctx.closePath();
    ctx.fill();
}

let lastFrame = 0;
function animateFx(now) {
    const dt = Math.min(2, (now - lastFrame) / (1000 / 60));
    lastFrame = now;
    if (fxCtx) {
        const shell = $('app-shell');
        const w = shell ? shell.clientWidth : 400;
        const h = shell ? shell.clientHeight : 700;
        fxCtx.clearRect(0, 0, w, h);

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 0.14 * dt;
            p.life -= p.decay * dt;
            p.rot += p.vRot * dt;

            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            fxCtx.save();
            fxCtx.globalAlpha = Math.max(0, p.life);
            fxCtx.translate(p.x, p.y);
            fxCtx.rotate(p.rot);
            fxCtx.fillStyle = p.color;
            if (p.shape === 'heart') {
                drawHeartParticle(fxCtx, p.size * 1.15);
            } else if (p.shape === 'star') {
                drawStarParticle(fxCtx, p.size * 0.85);
            } else {
                fxCtx.beginPath();
                fxCtx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
                fxCtx.fill();
                fxCtx.fillStyle = 'rgba(255,255,255,0.75)';
                fxCtx.beginPath();
                fxCtx.arc(-p.size * 0.18, -p.size * 0.18, p.size * 0.18, 0, Math.PI * 2);
                fxCtx.fill();
            }
            fxCtx.restore();
        }
    }
    framePending = particles.length > 0;
    if (framePending) requestAnimationFrame(animateFx);
}
