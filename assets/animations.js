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
})();
