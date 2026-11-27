// =============================================
// Animations du portfolio
// - Réseau de neurones interactif (hero)
// - Effet "décodage" sur le nom et les titres
// - Apparitions au scroll
// - Cartes projets en 3D au survol
// - Graphe VRP animé (2-opt en direct)
// - Barre de progression du scroll
// Tout est désactivé si l'utilisateur a demandé à réduire les animations.
// =============================================
(function () {
    'use strict';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // ---------- Utilitaires ----------
    function cssVar(name) {
        return getComputedStyle(document.body).getPropertyValue(name).trim();
    }

    function toRgb(color) {
        const c = color.replace('#', '');
        if (c.length === 3) {
            return [0, 1, 2].map(function (i) { return parseInt(c[i] + c[i], 16); });
        }
        if (c.length === 6) {
            return [0, 2, 4].map(function (i) { return parseInt(c.substr(i, 2), 16); });
        }
        const m = color.match(/\d+/g);
        return m ? m.slice(0, 3).map(Number) : [37, 99, 235];
    }

    function rgba(rgb, a) {
        return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')';
    }

    // Recalcule les couleurs quand on change de thème
    const themeListeners = [];
    new MutationObserver(function () {
        themeListeners.forEach(function (fn) { fn(); });
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // Lance une boucle d'animation seulement quand l'élément est visible
    function whenVisible(el, start, stop) {
        let visible = false;
        new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (e.isIntersecting && !visible) { visible = true; start(); }
                else if (!e.isIntersecting && visible) { visible = false; stop(); }
            });
        }, { threshold: 0.05 }).observe(el);
        document.addEventListener('visibilitychange', function () {
            if (!visible) return;
            if (document.hidden) stop(); else start();
        });
    }

    function setupCanvas(canvas, height) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = height || canvas.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { ctx: ctx, w: w, h: h };
    }

    // =============================================
    // 1. Effet "décodage" (scramble)
    // =============================================
    const GLYPHS = '01<>/\\{}[]#$%&*+=ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    function escapeHtml(ch) {
        return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch;
    }

    function scramble(el, duration) {
        if (reduceMotion) return;
        const text = el.dataset.text || el.textContent;
        el.dataset.text = text;
        const token = {};
        el._scrambleToken = token;
        el.setAttribute('aria-label', text);

        const reveals = Array.from(text).map(function (ch, i) {
            return (i / text.length) * duration * 0.7 + Math.random() * duration * 0.3;
        });
        const start = performance.now();

        function frame(now) {
            if (el._scrambleToken !== token) return;
            const t = now - start;
            let html = '';
            let done = true;
            Array.from(text).forEach(function (ch, i) {
                if (ch === ' ' || t >= reveals[i]) {
                    html += escapeHtml(ch);
                } else {
                    done = false;
                    html += '<span class="scramble-char">' +
                        escapeHtml(GLYPHS[Math.floor(Math.random() * GLYPHS.length)]) + '</span>';
                }
            });
            el.innerHTML = html;
            if (done) {
                el.textContent = text;
            } else {
                requestAnimationFrame(frame);
            }
        }
        requestAnimationFrame(frame);
    }

    const heroName = document.getElementById('typewriter-name');
    if (heroName) {
        heroName.style.cursor = 'pointer';
        heroName.title = 'Cliquez pour rejouer';
        setTimeout(function () { scramble(heroName, 1600); }, 250);
        heroName.addEventListener('click', function () { scramble(heroName, 1200); });
    }

    // =============================================
    // 2. Apparitions au scroll
    // =============================================
    if (!reduceMotion && 'IntersectionObserver' in window) {
        const groups = [
            '.hero-text > *',
            '.hero-image',
            '.section-title',
            '.section-subtitle',
            '.about-text p',
            '.about-card',
            '.cv-image',
            '.skill-category',
            '.project-card',
            '.timeline-item',
            '#contact .container > :not(.section-title):not(.section-subtitle) > *'
        ];

        const revealObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                revealObserver.unobserve(el);
                el.classList.add('is-visible');
                if (el.classList.contains('section-title')) {
                    setTimeout(function () { scramble(el, 700); }, el._revealDelay || 0);
                }
                // On retire les classes une fois l'animation finie pour
                // rendre la main aux styles d'origine (hover, etc.)
                setTimeout(function () {
                    el.classList.remove('reveal', 'is-visible');
                    el.style.removeProperty('--reveal-delay');
                }, 1100 + (el._revealDelay || 0));
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

        groups.forEach(function (selector) {
            const seen = new Map();
            document.querySelectorAll(selector).forEach(function (el) {
                // Décalage en cascade entre les éléments d'un même parent
                const parent = el.parentElement;
                const index = seen.get(parent) || 0;
                seen.set(parent, index + 1);
                el._revealDelay = Math.min(index, 6) * 90;
                el.style.setProperty('--reveal-delay', el._revealDelay + 'ms');
                el.classList.add('reveal');
                revealObserver.observe(el);
            });
        });
    }

    // =============================================
    // 3. Cartes projets en 3D au survol
    // =============================================
    if (!reduceMotion && finePointer) {
        document.querySelectorAll('.project-card').forEach(function (card) {
            card.classList.add('tilt');
            card.addEventListener('pointerenter', function () {
                card.style.transition = 'transform 0.1s linear, box-shadow 0.3s ease';
            });
            card.addEventListener('pointermove', function (e) {
                const r = card.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width;
                const py = (e.clientY - r.top) / r.height;
                const rx = (0.5 - py) * 10;
                const ry = (px - 0.5) * 12;
                card.style.transform = 'perspective(900px) rotateX(' + rx.toFixed(2) +
                    'deg) rotateY(' + ry.toFixed(2) + 'deg) translateY(-6px)';
                card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
                card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
            });
            card.addEventListener('pointerleave', function () {
                card.style.transition = 'transform 0.5s cubic-bezier(.2,.8,.2,1), box-shadow 0.3s ease';
                card.style.transform = '';
            });
        });
    }

    // =============================================
    // 4. Barre de progression du scroll
    // =============================================
    const progress = document.createElement('div');
    progress.className = 'scroll-progress';
    progress.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progress);
    function updateProgress() {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        progress.style.transform = 'scaleX(' + (max > 0 ? window.scrollY / max : 0) + ')';
    }
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
    updateProgress();

    // =============================================
    // 5. Réseau de neurones interactif (hero)
    // =============================================
    const heroCanvas = document.getElementById('hero-canvas');
    if (heroCanvas) {
        const hero = heroCanvas.parentElement;
        let ctx, W, H, nodes = [], pulses = [], raf = null, lastSpawn = 0;
        let accent = toRgb(cssVar('--accent'));
        const mouse = { x: -9999, y: -9999, active: false };

        themeListeners.push(function () { accent = toRgb(cssVar('--accent')); });

        function init() {
            const s = setupCanvas(heroCanvas);
            ctx = s.ctx; W = s.w; H = s.h;
            const count = Math.max(28, Math.min(110, Math.round((W * H) / 14000)));
            nodes = [];
            for (let i = 0; i < count; i++) {
                const speed = 0.15 + Math.random() * 0.3;
                const angle = Math.random() * Math.PI * 2;
                nodes.push({
                    x: Math.random() * W,
                    y: Math.random() * H,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    r: 1.2 + Math.random() * 1.8,
                    glow: 0
                });
            }
            pulses = [];
        }

        function linkDist() { return W < 700 ? 110 : 140; }

        function step(now) {
            const D = linkDist();
            const D2 = D * D;
            ctx.clearRect(0, 0, W, H);

            // Déplacement
            nodes.forEach(function (n) {
                if (mouse.active) {
                    const dx = mouse.x - n.x, dy = mouse.y - n.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < 40000) { // 200px : légère attraction
                        n.vx += dx * 0.00004;
                        n.vy += dy * 0.00004;
                    }
                }
                const sp = Math.hypot(n.vx, n.vy);
                if (sp > 0.9) { n.vx *= 0.9 / sp; n.vy *= 0.9 / sp; }
                n.x += n.vx; n.y += n.vy;
                if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
                if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
                n.glow *= 0.94;
            });

            // Liens + voisinage
            const adj = nodes.map(function () { return []; });
            ctx.lineWidth = 1;
            for (let i = 0; i < nodes.length; i++) {
                const a = nodes[i];
                for (let j = i + 1; j < nodes.length; j++) {
                    const b = nodes[j];
                    const dx = a.x - b.x, dy = a.y - b.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < D2) {
                        adj[i].push(j); adj[j].push(i);
                        const alpha = (1 - Math.sqrt(d2) / D) * 0.28;
                        ctx.strokeStyle = rgba(accent, alpha);
                        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
                    }
                }
                // Liens vers la souris
                if (mouse.active) {
                    const dx = a.x - mouse.x, dy = a.y - mouse.y;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d < 180) {
                        ctx.strokeStyle = rgba(accent, (1 - d / 180) * 0.55);
                        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
                        a.glow = Math.max(a.glow, 1 - d / 180);
                    }
                }
            }

            // Impulsions qui se propagent de neurone en neurone
            if (now - lastSpawn > 220 && pulses.length < 14) {
                lastSpawn = now;
                const i = Math.floor(Math.random() * nodes.length);
                if (adj[i].length) {
                    pulses.push({ from: i, to: adj[i][Math.floor(Math.random() * adj[i].length)], t: 0, hops: 0 });
                }
            }
            pulses = pulses.filter(function (p) {
                p.t += 0.028;
                const a = nodes[p.from], b = nodes[p.to];
                const t = Math.min(p.t, 1);
                const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
                const g = ctx.createRadialGradient(x, y, 0, x, y, 8);
                g.addColorStop(0, rgba(accent, 0.9));
                g.addColorStop(1, rgba(accent, 0));
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
                if (p.t >= 1) {
                    b.glow = 1;
                    const next = adj[p.to].filter(function (k) { return k !== p.from; });
                    if (next.length && p.hops < 5 && Math.random() < 0.75) {
                        p.from = p.to;
                        p.to = next[Math.floor(Math.random() * next.length)];
                        p.t = 0; p.hops++;
                        return true;
                    }
                    return false;
                }
                return true;
            });

            // Neurones
            nodes.forEach(function (n) {
                const r = n.r + n.glow * 2.5;
                if (n.glow > 0.05) {
                    ctx.fillStyle = rgba(accent, n.glow * 0.25);
                    ctx.beginPath(); ctx.arc(n.x, n.y, r * 3, 0, Math.PI * 2); ctx.fill();
                }
                ctx.fillStyle = rgba(accent, 0.45 + n.glow * 0.5);
                ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2); ctx.fill();
            });
        }

        function loop(now) { step(now); raf = requestAnimationFrame(loop); }

        init();
        if (reduceMotion) {
            step(0); // image fixe
        } else {
            whenVisible(hero,
                function () { if (!raf) raf = requestAnimationFrame(loop); },
                function () { cancelAnimationFrame(raf); raf = null; });

            hero.addEventListener('pointermove', function (e) {
                const r = heroCanvas.getBoundingClientRect();
                mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.active = true;
            });
            hero.addEventListener('pointerleave', function () { mouse.active = false; });
            hero.addEventListener('click', function (e) {
                // Clic : onde de choc qui repousse les neurones
                const r = heroCanvas.getBoundingClientRect();
                const cx = e.clientX - r.left, cy = e.clientY - r.top;
                nodes.forEach(function (n) {
                    const dx = n.x - cx, dy = n.y - cy;
                    const d = Math.hypot(dx, dy) || 1;
                    if (d < 260) {
                        const f = (1 - d / 260) * 4;
                        n.vx += (dx / d) * f; n.vy += (dy / d) * f; n.glow = 1;
                    }
                });
            });
        }

        let resizeTimer;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () { init(); if (reduceMotion) step(0); }, 150);
        });
    }

    // =============================================
    // 6. Graphe VRP : tournées construites puis optimisées en 2-opt
    // =============================================
    document.querySelectorAll('.vrp-canvas').forEach(function (canvas) {
        const COLORS = [null, '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'];
        let ctx, W, H, raf = null;
        let depot, customers, routes, phase, phaseStart, lastOpt, finalDist, fade;
        let accent = cssVar('--accent');
        let muted = cssVar('--text-muted');
        themeListeners.push(function () { accent = cssVar('--accent'); muted = cssVar('--text-muted'); });

        function color(i) { return i % COLORS.length === 0 ? accent : COLORS[i % COLORS.length]; }

        function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

        function routeLength(r) {
            let L = dist(depot, r[0]);
            for (let i = 0; i < r.length - 1; i++) L += dist(r[i], r[i + 1]);
            return L + dist(r[r.length - 1], depot);
        }

        function total() { return routes.reduce(function (s, r) { return s + routeLength(r); }, 0); }

        function newInstance() {
            const s = setupCanvas(canvas);
            ctx = s.ctx; W = s.w; H = s.h;
            depot = { x: W / 2, y: H / 2 };
            const n = W < 300 ? 12 : 16;
            customers = [];
            while (customers.length < n) {
                const c = { x: 14 + Math.random() * (W - 28), y: 14 + Math.random() * (H - 40), q: 1 + Math.floor(Math.random() * 3) };
                if (dist(c, depot) > 22) customers.push(c);
            }
            // Heuristique de balayage (sweep) avec capacité 8
            const offset = Math.random() * Math.PI * 2;
            const sorted = customers.slice().sort(function (a, b) {
                const aa = (Math.atan2(a.y - depot.y, a.x - depot.x) - offset + 4 * Math.PI) % (2 * Math.PI);
                const bb = (Math.atan2(b.y - depot.y, b.x - depot.x) - offset + 4 * Math.PI) % (2 * Math.PI);
                return aa - bb;
            });
            routes = [];
            let cur = [], load = 0;
            sorted.forEach(function (c) {
                if (load + c.q > 8) { routes.push(cur); cur = []; load = 0; }
                cur.push(c); load += c.q;
            });
            if (cur.length) routes.push(cur);
            // Ordre de visite volontairement mauvais au départ
            routes.forEach(function (r) {
                for (let i = r.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    const t = r[i]; r[i] = r[j]; r[j] = t;
                }
            });
            phase = 'draw'; phaseStart = performance.now(); lastOpt = 0; fade = 1;
        }

        // Cherche un mouvement 2-opt améliorant ; renvoie true s'il en applique un
        function twoOptStep() {
            const order = routes.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; });
            for (let k = 0; k < order.length; k++) {
                const r = routes[order[k]];
                const path = [depot].concat(r, [depot]);
                for (let i = 1; i < path.length - 2; i++) {
                    for (let j = i + 1; j < path.length - 1; j++) {
                        const delta = dist(path[i - 1], path[j]) + dist(path[i], path[j + 1]) -
                            dist(path[i - 1], path[i]) - dist(path[j], path[j + 1]);
                        if (delta < -0.5) {
                            const seg = r.slice(i - 1, j).reverse();
                            r.splice.apply(r, [i - 1, seg.length].concat(seg));
                            return true;
                        }
                    }
                }
            }
            return false;
        }

        function draw(progressRatio) {
            ctx.clearRect(0, 0, W, H);
            ctx.globalAlpha = fade;
            ctx.lineWidth = 2;
            ctx.lineJoin = 'round';
            routes.forEach(function (r, idx) {
                const pts = [depot].concat(r, [depot]);
                const segs = pts.length - 1;
                const upto = progressRatio * segs;
                ctx.strokeStyle = color(idx);
                ctx.beginPath();
                ctx.moveTo(pts[0].x, pts[0].y);
                let head = pts[0];
                for (let s = 0; s < segs; s++) {
                    if (s + 1 <= upto) {
                        ctx.lineTo(pts[s + 1].x, pts[s + 1].y); head = pts[s + 1];
                    } else {
                        const t = upto - s;
                        if (t > 0) {
                            head = { x: pts[s].x + (pts[s + 1].x - pts[s].x) * t, y: pts[s].y + (pts[s + 1].y - pts[s].y) * t };
                            ctx.lineTo(head.x, head.y);
                        }
                        break;
                    }
                }
                ctx.stroke();
                if (progressRatio < 1) { // camion en tête de tournée
                    ctx.fillStyle = color(idx);
                    ctx.beginPath(); ctx.arc(head.x, head.y, 4, 0, Math.PI * 2); ctx.fill();
                }
            });
            // Clients
            customers.forEach(function (c) {
                ctx.fillStyle = muted;
                ctx.beginPath(); ctx.arc(c.x, c.y, 2 + c.q * 0.8, 0, Math.PI * 2); ctx.fill();
            });
            // Dépôt
            ctx.fillStyle = accent;
            ctx.fillRect(depot.x - 6, depot.y - 6, 12, 12);
            // Légende
            ctx.font = '600 11px system-ui, sans-serif';
            ctx.fillStyle = muted;
            const label = phase === 'draw' ? 'Construction (sweep)…' : phase === 'opt' ? 'Optimisation 2-opt…' : 'Optimisé ✓';
            ctx.fillText(label, 8, H - 8);
            const d = 'Distance : ' + Math.round(phase === 'hold' || phase === 'fade' ? finalDist : total());
            ctx.fillText(d, W - ctx.measureText(d).width - 8, H - 8);
            ctx.globalAlpha = 1;
        }

        function loop(now) {
            const t = now - phaseStart;
            if (phase === 'draw') {
                draw(Math.min(t / 1600, 1));
                if (t > 1700) { phase = 'opt'; phaseStart = now; }
            } else if (phase === 'opt') {
                if (now - lastOpt > 110) {
                    lastOpt = now;
                    if (!twoOptStep()) { phase = 'hold'; phaseStart = now; finalDist = total(); }
                }
                draw(1);
            } else if (phase === 'hold') {
                draw(1);
                if (t > 2200) { phase = 'fade'; phaseStart = now; }
            } else if (phase === 'fade') {
                fade = Math.max(0, 1 - t / 400);
                draw(1);
                if (fade === 0) newInstance();
            }
            raf = requestAnimationFrame(loop);
        }

        newInstance();
        if (reduceMotion) {
            while (twoOptStep()) { /* solution finale directement */ }
            phase = 'hold'; finalDist = total(); draw(1);
            return;
        }
        whenVisible(canvas,
            function () { if (!raf) { phaseStart = performance.now(); raf = requestAnimationFrame(loop); } },
            function () { cancelAnimationFrame(raf); raf = null; });

        let resizeTimer;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(newInstance, 200);
        });
    });

    // =============================================
    // 7. Animations des cartes projets (pilotées par le temps)
    // =============================================
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    const GREEN = '#10b981';

    function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
    function seg(t, a, b) { return clamp01((t - a) / (b - a)); }
    function easeOut(x) { return 1 - Math.pow(1 - clamp01(x), 3); }
    function easeBack(x) {
        x = clamp01(x);
        const c1 = 1.7, c3 = c1 + 1;
        return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    function rr(ctx, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }
    function seeded(seed) {
        return function () {
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    const PROJECT_ANIMS = {};

    // ---------- OrdoTogo : ordonnance -> QR -> scan -> délivrée ----------
    PROJECT_ANIMS.ordo = function (A) {
        const PERIOD = 8000, N = 13;
        return {
            staticTime: 5600,
            draw: function (time) {
                const ctx = A.ctx, W = A.W, H = A.H, C = A.colors;
                const cycle = Math.floor(time / PERIOD);
                const t = time % PERIOD;
                ctx.clearRect(0, 0, W, H);
                ctx.globalAlpha = 1 - seg(t, 7400, 7900);

                // Ordonnance (médecin)
                const dx = 12, dy = 16, dw = Math.min(70, W * 0.24), dh = 92;
                const docIn = easeOut(seg(t, 0, 350));
                ctx.save();
                ctx.globalAlpha *= docIn;
                ctx.fillStyle = C.card; rr(ctx, dx, dy, dw, dh, 6); ctx.fill();
                ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.stroke();
                ctx.fillStyle = C.accent; ctx.font = '700 12px ' + SANS;
                ctx.fillText('Rx', dx + 7, dy + 17);
                ctx.fillStyle = C.muted; ctx.font = '600 7px ' + SANS;
                ctx.fillText('Dr. Médecin', dx + 24, dy + 15);
                const lines = [0.8, 0.65, 0.75, 0.5, 0.7, 0.4];
                lines.forEach(function (L, i) {
                    const p = easeOut(seg(t, 300 + i * 170, 470 + i * 170));
                    ctx.fillStyle = C.muted; ctx.globalAlpha = (1 - seg(t, 7400, 7900)) * docIn * 0.55;
                    ctx.fillRect(dx + 7, dy + 28 + i * 10, (dw - 14) * L * p, 3);
                });
                ctx.restore();

                // Flèche vers le QR
                const qs = Math.min(66, H - 60), qx = Math.round(W / 2 - qs / 2), qy = 22;
                const ap = easeOut(seg(t, 1300, 1650));
                ctx.save();
                ctx.strokeStyle = C.accent; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(dx + dw + 4, qy + qs / 2);
                ctx.lineTo(dx + dw + 4 + (qx - 6 - dx - dw - 4) * ap, qy + qs / 2); ctx.stroke();
                ctx.restore();

                // QR code (modules qui apparaissent)
                const rnd = seeded(cycle * 9973 + 7);
                const m = qs / N;
                ctx.fillStyle = '#ffffff';
                const qrIn = seg(t, 1500, 1700);
                ctx.save();
                ctx.globalAlpha *= qrIn;
                rr(ctx, qx - 4, qy - 4, qs + 8, qs + 8, 4); ctx.fill();
                const ok = t > 4100;
                ctx.strokeStyle = ok ? GREEN : C.muted; ctx.lineWidth = ok ? 2 : 1; ctx.stroke();
                ctx.restore();
                function finder(r, c) { return r < 7 && c < 7 || r < 7 && c >= N - 7 || r >= N - 7 && c < 7; }
                function finderOn(r, c) {
                    const rr0 = r >= N - 7 ? r - (N - 7) : r, cc0 = c >= N - 7 ? c - (N - 7) : c;
                    const ring = rr0 === 0 || rr0 === 6 || cc0 === 0 || cc0 === 6;
                    const core = rr0 >= 2 && rr0 <= 4 && cc0 >= 2 && cc0 <= 4;
                    return ring || core;
                }
                for (let r = 0; r < N; r++) {
                    for (let c = 0; c < N; c++) {
                        const isF = finder(r, c);
                        const on = isF ? finderOn(r, c) : rnd() < 0.5;
                        const appear = isF ? 1600 : 1700 + rnd() * 900;
                        if (!on) continue;
                        const a = seg(t, appear, appear + 150);
                        if (a <= 0) continue;
                        ctx.save(); ctx.globalAlpha *= a;
                        ctx.fillStyle = '#0f172a';
                        ctx.fillRect(qx + c * m, qy + r * m, Math.ceil(m), Math.ceil(m));
                        ctx.restore();
                    }
                }

                // Téléphone de la pharmacie
                const pw = Math.min(50, W * 0.17), ph = 92, px = W - 12 - pw, py = 16;
                const phIn = easeOut(seg(t, 2500, 2850));
                ctx.save();
                ctx.globalAlpha *= phIn;
                ctx.translate((1 - phIn) * 20, 0);
                ctx.fillStyle = C.card; rr(ctx, px, py, pw, ph, 9); ctx.fill();
                ctx.strokeStyle = C.text; ctx.lineWidth = 1.5; ctx.stroke();
                ctx.fillStyle = C.muted; ctx.fillRect(px + pw / 2 - 6, py + 5, 12, 2);
                const sx = px + 5, sy = py + 12, sw = pw - 10, sh = ph - 22;
                ctx.fillStyle = C.accentLight; rr(ctx, sx, sy, sw, sh, 4); ctx.fill();
                ctx.restore();

                // Faisceau + ligne de scan
                if (t > 2900 && t < 4200) {
                    const k = (t - 2900) / 1300;
                    const yLine = qy + (0.5 - 0.5 * Math.cos(k * Math.PI * 3)) * qs;
                    ctx.save();
                    ctx.fillStyle = C.accentRgba(0.12);
                    ctx.beginPath(); ctx.moveTo(px + 2, py + ph / 2 - 10); ctx.lineTo(px + 2, py + ph / 2 + 10);
                    ctx.lineTo(qx + qs + 4, qy + qs + 4); ctx.lineTo(qx + qs + 4, qy - 4); ctx.closePath(); ctx.fill();
                    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 8;
                    ctx.beginPath(); ctx.moveTo(qx - 6, yLine); ctx.lineTo(qx + qs + 6, yLine); ctx.stroke();
                    ctx.restore();
                    // viseur dans l'écran
                    ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5;
                    const vx = sx + sw / 2, vy = sy + sh / 2, v = Math.min(sw, sh) * 0.32;
                    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) {
                        ctx.beginPath();
                        ctx.moveTo(vx + d[0] * v, vy + d[1] * v + -d[1] * 5);
                        ctx.lineTo(vx + d[0] * v, vy + d[1] * v);
                        ctx.lineTo(vx + d[0] * v + -d[0] * 5, vy + d[1] * v);
                        ctx.stroke();
                    });
                    ctx.restore();
                }

                // Validation sur le téléphone
                const ck = seg(t, 4200, 4900);
                if (ck > 0) {
                    const cx = sx + sw / 2, cy = sy + sh / 2, R = Math.min(sw, sh) * 0.3;
                    ctx.save();
                    ctx.strokeStyle = GREEN; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
                    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * easeOut(seg(t, 4200, 4600))); ctx.stroke();
                    const cp = easeOut(seg(t, 4550, 4900));
                    if (cp > 0) {
                        const p1 = [cx - R * 0.45, cy + R * 0.02], p2 = [cx - R * 0.1, cy + R * 0.35], p3 = [cx + R * 0.5, cy - R * 0.3];
                        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]);
                        if (cp < 0.4) {
                            const k2 = cp / 0.4; ctx.lineTo(p1[0] + (p2[0] - p1[0]) * k2, p1[1] + (p2[1] - p1[1]) * k2);
                        } else {
                            const k3 = (cp - 0.4) / 0.6; ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p2[0] + (p3[0] - p2[0]) * k3, p2[1] + (p3[1] - p2[1]) * k3);
                        }
                        ctx.stroke();
                    }
                    ctx.restore();
                }

                // Tampon "DÉLIVRÉE" sur l'ordonnance
                const st = seg(t, 5000, 5350);
                if (st > 0) {
                    const sc = 1.8 - 0.8 * easeOut(st);
                    ctx.save();
                    ctx.globalAlpha *= st;
                    ctx.translate(dx + dw / 2, dy + dh / 2 + 8); ctx.rotate(-0.22); ctx.scale(sc, sc);
                    ctx.strokeStyle = GREEN; ctx.lineWidth = 1.5;
                    rr(ctx, -30, -9, 60, 18, 3); ctx.stroke();
                    ctx.fillStyle = GREEN; ctx.font = '800 9px ' + SANS; ctx.textAlign = 'center';
                    ctx.fillText('DÉLIVRÉE', 0, 3.5);
                    ctx.restore();
                }

                // Étapes
                const steps = ['Rédaction', 'QR code', 'Scan', 'Délivrée'];
                const cur = t < 1500 ? 0 : t < 2900 ? 1 : t < 4600 ? 2 : 3;
                ctx.font = '600 9px ' + SANS; ctx.textAlign = 'left';
                let x = 12;
                const yS = H - 12;
                steps.forEach(function (label, i) {
                    const active = i === cur, done = i < cur;
                    ctx.fillStyle = active ? (i === 3 ? GREEN : C.accent) : done ? C.text : C.muted;
                    ctx.globalAlpha = (1 - seg(t, 7400, 7900)) * (active || done ? 1 : 0.6);
                    ctx.beginPath(); ctx.arc(x + 3, yS - 3, 3, 0, Math.PI * 2); ctx.fill();
                    ctx.fillText(label, x + 9, yS);
                    x += 9 + ctx.measureText(label).width + 10;
                });
                ctx.globalAlpha = 1;
            }
        };
    };

    // ---------- Plateforme de stage : recherche, filtrage, candidature ----------
    PROJECT_ANIMS.search = function (A) {
        const PERIOD = 9000;
        const DOMAIN = { data: null, web: '#f59e0b', cyber: '#ec4899' };
        const OFFERS = [
            { t: 'Data Analyst', c: 'Lyon', d: 'data', k: ['data', 'lyon'] },
            { t: 'Dev Web React', c: 'Paris', d: 'web', k: ['web', 'paris'] },
            { t: 'Pentest', c: 'Lyon', d: 'cyber', k: ['cyber', 'lyon'] },
            { t: 'Data Engineer', c: 'Lyon', d: 'data', k: ['data', 'lyon'] },
            { t: 'Analyste SOC', c: 'Paris', d: 'cyber', k: ['cyber', 'paris'] },
            { t: 'BI / Power BI', c: 'Lyon', d: 'data', k: ['data', 'lyon'] }
        ];
        const QUERIES = ['data lyon', 'cyber', 'web paris'];
        return {
            staticTime: 5200,
            draw: function (time) {
                const ctx = A.ctx, W = A.W, H = A.H, C = A.colors;
                const q = QUERIES[Math.floor(time / PERIOD) % QUERIES.length];
                const t = time % PERIOD;
                const words = q.split(' ');
                const match = OFFERS.map(function (o) { return words.every(function (w) { return o.k.indexOf(w) >= 0; }); });
                const order = OFFERS.map(function (_, i) { return i; })
                    .sort(function (a, b) { return (match[b] - match[a]) || (a - b); });
                const slotOf = []; order.forEach(function (idx, slot) { slotOf[idx] = slot; });
                ctx.clearRect(0, 0, W, H);

                // Barre de recherche
                const typed = t < 400 ? 0 : t < 7600
                    ? Math.min(q.length, Math.floor(seg(t, 400, 1700) * q.length + 0.0001))
                    : Math.max(0, q.length - Math.floor(seg(t, 7600, 8200) * q.length));
                ctx.fillStyle = C.card; rr(ctx, 10, 9, W - 20, 22, 11); ctx.fill();
                ctx.strokeStyle = C.accent; ctx.lineWidth = 1.2; ctx.stroke();
                ctx.strokeStyle = C.muted; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(23, 19, 4, 0, Math.PI * 2); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(26, 22.5); ctx.lineTo(29, 25.5); ctx.stroke();
                ctx.font = '500 10px ' + SANS; ctx.fillStyle = C.text; ctx.textAlign = 'left';
                const txt = q.slice(0, typed);
                ctx.fillText(txt, 36, 23.5);
                if (Math.floor(time / 450) % 2 === 0) {
                    const cw = ctx.measureText(txt).width;
                    ctx.fillStyle = C.accent; ctx.fillRect(37 + cw, 14, 1.2, 12);
                }

                // Cartes d'offres
                const filt = t < 7600 ? easeOut(seg(t, 1800, 2500)) : 1 - easeOut(seg(t, 7600, 8300));
                const top = 38, gap = 6, cols = 3;
                const cw2 = (W - 20 - gap * (cols - 1)) / cols;
                const ch = (H - top - 22 - gap) / 2;
                function pos(slot) { return { x: 10 + (slot % cols) * (cw2 + gap), y: top + Math.floor(slot / cols) * (ch + gap) }; }
                const applied = t > 4500 && t < 7600;
                const firstMatch = order[0];
                OFFERS.forEach(function (o, i) {
                    const a = pos(i), b = pos(slotOf[i]);
                    const x = a.x + (b.x - a.x) * filt, y = a.y + (b.y - a.y) * filt;
                    const dim = match[i] ? 1 : 1 - 0.7 * filt;
                    ctx.save();
                    ctx.globalAlpha = dim;
                    ctx.fillStyle = C.card; rr(ctx, x, y, cw2, ch, 6); ctx.fill();
                    ctx.strokeStyle = match[i] && filt > 0.5 ? C.accent : C.accentRgba(0.25);
                    ctx.lineWidth = match[i] && filt > 0.5 ? 1.5 : 1; ctx.stroke();
                    // pastille domaine
                    const dc = DOMAIN[o.d] || C.accent;
                    ctx.fillStyle = dc; ctx.globalAlpha = dim * 0.9;
                    rr(ctx, x + 6, y + 6, 26, 9, 4.5); ctx.fill();
                    ctx.globalAlpha = dim;
                    ctx.fillStyle = '#fff'; ctx.font = '700 6.5px ' + SANS; ctx.textAlign = 'center';
                    ctx.fillText(o.d.toUpperCase(), x + 19, y + 13);
                    ctx.textAlign = 'left';
                    ctx.fillStyle = C.text; ctx.font = '700 8.5px ' + SANS;
                    ctx.fillText(o.t, x + 6, y + 26, cw2 - 10);
                    if (applied && i === firstMatch) {
                        ctx.fillStyle = GREEN; ctx.font = '700 8px ' + SANS;
                        ctx.fillText('✓ Postulé', x + 6, y + ch - 6);
                    } else {
                        ctx.fillStyle = C.muted; ctx.font = '500 8px ' + SANS;
                        ctx.fillText(o.c, x + 6, y + ch - 6);
                    }
                    ctx.restore();
                    // clic sur la première offre trouvée
                    if (i === firstMatch && t > 3900 && t < 4700) {
                        const k = seg(t, 3900, 4700);
                        ctx.save();
                        ctx.strokeStyle = C.accent; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2;
                        ctx.beginPath(); ctx.arc(x + cw2 * 0.65, y + ch * 0.55, 4 + k * 22, 0, Math.PI * 2); ctx.stroke();
                        ctx.restore();
                    }
                });

                // Compteur
                const n = match.filter(Boolean).length;
                ctx.font = '600 9px ' + SANS; ctx.textAlign = 'left';
                ctx.fillStyle = C.muted;
                ctx.globalAlpha = filt;
                ctx.fillText(n + (n > 1 ? ' offres trouvées' : ' offre trouvée'), 10, H - 8);
                if (applied) {
                    ctx.fillStyle = GREEN; ctx.textAlign = 'right';
                    ctx.fillText('Candidature envoyée', W - 10, H - 8);
                }
                ctx.globalAlpha = 1; ctx.textAlign = 'left';
            }
        };
    };

    // ---------- Base de données : MCD, requête SQL, flux de données ----------
    PROJECT_ANIMS.mcd = function (A) {
        const PERIOD = 9500;
        const SQL = [
            [['SELECT ', 'k'], ['nom, titre ', 'v'], ['FROM ', 'k'], ['utilisateur', 'v']],
            [['JOIN ', 'k'], ['participe ', 'v'], ['JOIN ', 'k'], ['projet', 'v'], [';', 'v']]
        ];
        return {
            staticTime: 7000,
            draw: function (time) {
                const ctx = A.ctx, W = A.W, H = A.H, C = A.colors;
                const t = time % PERIOD;
                ctx.clearRect(0, 0, W, H);
                const fade = 1 - seg(t, 8900, 9400);

                const bw = Math.min(78, W * 0.29), bh = 54, by = 8;
                const boxes = [
                    { name: 'UTILISATEUR', x: 8, attrs: ['id_user', 'nom', 'email'], at: 0 },
                    { name: 'PROJET', x: W - 8 - bw, attrs: ['id_projet', 'titre', 'date_debut'], at: 350 }
                ];
                const ax = W / 2, ay = by + bh / 2 + 4, arx = Math.min(32, W * 0.12), ary = 13;

                // Flux de données (avant les boîtes pour passer dessous)
                const flowOn = t > 4700 && t < 8400;
                const hl = [0, 0, 0];

                // Liens + cardinalités
                const lp = easeOut(seg(t, 1100, 1800));
                ctx.save(); ctx.globalAlpha = fade;
                ctx.strokeStyle = C.muted; ctx.lineWidth = 1.2;
                const l1a = boxes[0].x + bw, l1b = ax - arx;
                const l2a = ax + arx, l2b = boxes[1].x;
                ctx.beginPath(); ctx.moveTo(l1a, ay); ctx.lineTo(l1a + (l1b - l1a) * lp, ay); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(l2b, ay); ctx.lineTo(l2b - (l2b - l2a) * lp, ay); ctx.stroke();
                ctx.globalAlpha = fade * seg(t, 1600, 1900);
                ctx.fillStyle = C.accent; ctx.font = '700 8px ' + MONO; ctx.textAlign = 'center';
                ctx.fillText('0,n', (l1a + l1b) / 2, ay - 4);
                ctx.fillText('1,n', (l2a + l2b) / 2, ay - 4);
                ctx.restore();

                if (flowOn) {
                    for (let k = 0; k < 3; k++) {
                        const p = ((t - 4700) / 1400 + k / 3) % 1;
                        const xs = l1a - 6 + (l2b + 6 - (l1a - 6)) * p;
                        if (p < 0.12) hl[0] = 1; else if (p > 0.42 && p < 0.58) hl[2] = 1; else if (p > 0.88) hl[1] = 1;
                        ctx.save(); ctx.globalAlpha = fade;
                        ctx.fillStyle = GREEN; ctx.shadowColor = GREEN; ctx.shadowBlur = 8;
                        ctx.beginPath(); ctx.arc(xs, ay, 3, 0, Math.PI * 2); ctx.fill();
                        ctx.restore();
                    }
                }

                // Entités
                boxes.forEach(function (b, i) {
                    const s = easeBack(seg(t, b.at, b.at + 500));
                    if (s <= 0) return;
                    ctx.save();
                    ctx.globalAlpha = fade * clamp01(s);
                    ctx.translate(b.x + bw / 2, by + bh / 2); ctx.scale(s, s); ctx.translate(-bw / 2, -bh / 2);
                    if (hl[i]) { ctx.shadowColor = GREEN; ctx.shadowBlur = 12; }
                    ctx.fillStyle = C.card; rr(ctx, 0, 0, bw, bh, 5); ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.strokeStyle = hl[i] ? GREEN : C.accent; ctx.lineWidth = 1.2; ctx.stroke();
                    ctx.save(); rr(ctx, 0, 0, bw, 13, 5); ctx.clip();
                    ctx.fillStyle = hl[i] ? GREEN : C.accent; ctx.fillRect(0, 0, bw, 13);
                    ctx.restore();
                    ctx.fillStyle = '#fff'; ctx.font = '800 7.5px ' + SANS; ctx.textAlign = 'center';
                    ctx.fillText(b.name, bw / 2, 9.5);
                    ctx.textAlign = 'left'; ctx.font = '500 8px ' + MONO;
                    b.attrs.forEach(function (a, k) {
                        ctx.fillStyle = k === 0 ? C.text : C.muted;
                        ctx.fillText(a, 6, 24 + k * 11, bw - 10);
                        if (k === 0) { ctx.fillRect(6, 25.5, Math.min(ctx.measureText(a).width, bw - 10), 0.8); }
                    });
                    ctx.restore();
                });

                // Association
                const as = easeBack(seg(t, 700, 1200));
                if (as > 0) {
                    ctx.save(); ctx.globalAlpha = fade * clamp01(as);
                    ctx.translate(ax, ay); ctx.scale(as, as);
                    if (hl[2]) { ctx.shadowColor = GREEN; ctx.shadowBlur = 12; }
                    ctx.fillStyle = C.card; ctx.beginPath(); ctx.ellipse(0, 0, arx, ary, 0, 0, Math.PI * 2); ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.strokeStyle = hl[2] ? GREEN : C.accent; ctx.lineWidth = 1.2; ctx.stroke();
                    ctx.fillStyle = C.text; ctx.font = '800 7px ' + SANS; ctx.textAlign = 'center';
                    ctx.fillText('PARTICIPE', 0, 2.5);
                    ctx.restore();
                }

                // Terminal SQL
                const ty = by + bh + 10, th = H - ty - 8;
                const tIn = easeOut(seg(t, 1900, 2300));
                if (tIn > 0) {
                    ctx.save(); ctx.globalAlpha = fade * tIn;
                    ctx.fillStyle = '#0f172a'; rr(ctx, 8, ty, W - 16, th, 6); ctx.fill();
                    ['#ef4444', '#f59e0b', '#10b981'].forEach(function (c, i) {
                        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(16 + i * 8, ty + 7, 2.2, 0, Math.PI * 2); ctx.fill();
                    });
                    ctx.font = '500 8.5px ' + MONO; ctx.textAlign = 'left';
                    const total = SQL.reduce(function (s, line) { return s + line.reduce(function (a, p) { return a + p[0].length; }, 0); }, 0);
                    let budget = Math.floor(seg(t, 2400, 4500) * total);
                    let caret = null;
                    SQL.forEach(function (line, li) {
                        let x = 14;
                        const y = ty + 22 + li * 12;
                        if (li === 0) { ctx.fillStyle = '#64748b'; ctx.fillText('>', x, y); }
                        x += 10;
                        line.forEach(function (part) {
                            const show = part[0].slice(0, Math.max(0, budget));
                            budget -= part[0].length;
                            ctx.fillStyle = part[1] === 'k' ? '#60a5fa' : '#e2e8f0';
                            ctx.fillText(show, x, y);
                            x += ctx.measureText(show).width;
                            if (show.length && show.length < part[0].length) caret = [x, y];
                        });
                        if (budget <= 0 && !caret && li === SQL.length - 1) caret = [x, y];
                        if (budget > 0 && li === SQL.length - 1) caret = [x, y];
                    });
                    if (caret && t < 4700 && Math.floor(time / 400) % 2 === 0) {
                        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(caret[0] + 1, caret[1] - 8, 5, 10);
                    }
                    const r = seg(t, 5600, 6000);
                    if (r > 0) {
                        ctx.globalAlpha = fade * r;
                        ctx.fillStyle = GREEN; ctx.font = '700 8.5px ' + MONO;
                        ctx.fillText('✓ 12 lignes (3 ms)', 24, ty + th - 7);
                    }
                    ctx.restore();
                }
            }
        };
    };

    function mountProjectAnim(canvas) {
        const factory = PROJECT_ANIMS[canvas.dataset.anim];
        if (!factory) return;
        const api = { colors: {} };
        let anim, raf = null, t0 = 0, elapsed = 0;

        function readColors() {
            const acc = cssVar('--accent');
            const rgb = toRgb(acc);
            api.colors = {
                accent: acc,
                accentLight: cssVar('--accent-light'),
                accentRgba: function (a) { return rgba(rgb, a); },
                text: cssVar('--text-primary'),
                muted: cssVar('--text-muted'),
                card: cssVar('--card-bg')
            };
        }
        function init() {
            const s = setupCanvas(canvas);
            api.ctx = s.ctx; api.W = s.w; api.H = s.h;
            anim = factory(api);
        }
        function render(time) { api.ctx.save(); anim.draw(time); api.ctx.restore(); }
        function loop(now) { elapsed = Math.max(0, now - t0); render(elapsed); raf = requestAnimationFrame(loop); }

        readColors(); init();
        themeListeners.push(function () { readColors(); if (reduceMotion || !raf) render(reduceMotion ? anim.staticTime : elapsed); });

        if (reduceMotion) { render(anim.staticTime); }
        else {
            render(0);
            whenVisible(canvas,
                function () { if (!raf) { t0 = performance.now() - elapsed; raf = requestAnimationFrame(loop); } },
                function () { cancelAnimationFrame(raf); raf = null; });
        }
        let resizeTimer;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () { init(); render(reduceMotion ? anim.staticTime : elapsed); }, 150);
        });
    }

    document.querySelectorAll('.project-anim').forEach(mountProjectAnim);
})();
