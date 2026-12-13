(() => {
    'use strict';

    const inks = ['#202944', '#ef5444', '#147bb9', '#15936b', '#ef9918', '#9358d5', '#fff9eb'];
    const widths = [4, 9, 23];
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const seconds = 60, revealTime = 4;
    const maxInk = 3900, maxMarks = 75;
    // One 18-bit coordinate pair per three characters. A whole stroke is one
    // room action and one undo step, no matter how many touch events arrived.
    function stroke(color, width, points) {
        let encoded = String(color) + width;
        for (const [x,y] of points) {
            const n = (x << 9) | y;
            encoded += alphabet[n >> 12] + alphabet[n >> 6 & 63] + alphabet[n & 63];
        }
        return encoded;
    }

    function pointsOf(mark) {
        const result = [];
        for (let i = 2; i < mark.length; i += 3) {
            const n = alphabet.indexOf(mark[i]) << 12 | alphabet.indexOf(mark[i+1]) << 6 | alphabet.indexOf(mark[i+2]);
            result.push([n >> 9, n & 511]);
        }
        return result;
    }

    function valid(mark) {
        return typeof mark === 'string' && mark.length <= 602 && /^[0-6][0-2](?:[A-Za-z0-9_-]{3})+$/.test(mark) &&
            pointsOf(mark).every(([x,y]) => x <= 480 && y <= 320);
    }

    // Small original line drawings also serve as examples for the computer's
    // shape matcher. Store coordinates at half size for readability.
    function line(color, ...xy) {
        const points = [];
        for (let i = 0; i < xy.length; i += 2) points.push([xy[i]*2, xy[i+1]*2]);
        return stroke(color, 1, points);
    }

    function arc(color, x, y, rx, ry = rx, start = 0, end = 2) {
        const points = [];
        for (let i = 0; i <= 28; i++) {
            const angle = (start + (end-start)*i/28)*Math.PI;
            points.push(Math.round(x+Math.cos(angle)*rx), Math.round(y+Math.sin(angle)*ry));
        }
        return line(color, ...points);
    }

    const art = {
        house: [line(0,66,76,66,138,174,138,174,76), line(1,48,79,120,21,192,79,48,79),
            line(4,110,136,110,98,132,98,132,136), line(2,77,95,96,95,96,115,77,115,77,95),
            line(2,144,95,163,95,163,115,144,115,144,95),line(0,149,41,149,20,163,20,163,54)],
        sun: [arc(4,120,80,38), ...Array.from({ length: 10 }, (_,i) => {
            const a = i*Math.PI/5;
            return line(4, ...[49,65].flatMap(r => [Math.round(120+Math.cos(a)*r),Math.round(80+Math.sin(a)*r)]));
        }),line(0,108,71,108,75),line(0,132,71,132,75),arc(0,120,87,15,10,.1,.9)],
        fish: [arc(2,105,80,62,36),line(2,164,78,203,46,196,80,203,114,164,82),
            line(2,94,44,113,25,130,47),arc(2,60,80,21,34,-.35,.35),arc(0,62,73,3),
            line(2,104,77,122,68,119,87,104,77),arc(2,32,51,5),arc(2,42,34,8)],
        boat: [line(0,42,102,200,102,170,132,68,132,42,102),line(0,115,100,115,17),
            line(1,116,22,168,87,116,87),line(4,105,38,62,88,105,88,105,38),
            line(2,30,140,50,135,70,140,90,135,110,140,130,135,150,140,170,135,190,140,210,135)],
        flower: [...Array.from({length:6},(_,i) => arc(5,120+30*Math.cos(i*Math.PI/3),59+30*Math.sin(i*Math.PI/3),16)),
            arc(4,120,59,14),line(3,120,103,120,146),line(3,120,136,92,129,83,112,108,117,120,136),
            line(3,120,128,141,106,162,105,146,121,120,128)],
        tree: [line(0,107,99,102,141,137,141,132,99),line(3,120,12,82,56,100,56,65,92,84,92,49,115,191,115,156,92,175,92,140,56,158,56,120,12),
            line(3,62,142,176,142)],
        apple: [line(1,120,50,101,42,84,42,68,55,62,78,69,107,87,134,103,140,120,134,138,140,154,134,171,107,178,78,172,55,156,42,139,42,120,50),
            line(0,120,52,123,30,135,16),line(3,122,38,111,19,86,14,92,29,122,38),arc(1,95,78,15,18,1,1.45)],
        cat: [line(0,57,70,58,24,93,50,147,50,182,24,183,70,188,97,178,118,151,133,88,133,62,118,52,97,57,70),
            arc(0,92,80,6),arc(0,148,80,6),line(1,113,94,127,94,120,101,113,94),
            line(0,109,110,120,102,131,110),line(0,84,98,32,92),line(0,84,107,32,116),line(0,156,98,208,92),line(0,156,107,208,116)],
        umbrella: [arc(1,120,80,77,60,1,2),line(1,43,80,68,72,94,80,120,72,146,80,172,72,197,80),
            line(0,120,73,120,124),arc(0,106,124,14,14,0,1),line(0,120,19,120,12),
            line(2,39,21,32,33),line(2,188,16,181,28),line(2,207,46,200,58)],
        snowman: [arc(2,120,105,39),arc(2,120,43,23),line(0,89,28,151,28),
            line(0,106,26,106,10,134,10,134,26),line(4,120,43,147,46,120,51),
            line(0,111,39,111,40),line(0,129,39,129,40),line(0,83,91,51,66),line(0,157,91,189,66),
            line(1,96,68,144,68,135,82,150,101),line(0,120,94,120,95),line(0,120,110,120,111)],
        balloon: [arc(1,120,56,38,46),line(1,120,101,114,110,126,110,120,101),
            line(0,120,111,129,123,117,136,121,149),arc(1,120,56,27,34,1.05,1.35)],
        pizza: [line(4,54,46,120,143,186,46),arc(4,120,86,78,68,1.17,1.83),
            arc(4,120,84,69,53,1.19,1.81),arc(1,96,61,9),arc(1,142,63,9),arc(1,120,95,10),
            line(3,117,52,123,57),line(3,102,79,108,76)],
        glasses: [arc(0,76,88,35,29),arc(0,164,88,35,29),arc(0,120,85,9,9,1,2),
            line(0,41,81,23,45,35,36),line(0,199,81,217,45,205,36),line(2,59,88,74,73),line(2,147,88,162,73)],
        car: [line(2,44,114,21,114,21,78,54,71,81,38,151,38,181,72,215,82,218,114,196,114),
            arc(0,63,115,18),arc(0,177,115,18),line(2,81,114,159,114),
            line(2,54,71,181,72),line(2,118,40,118,71),line(4,202,94,214,94)],
        crown: [line(4,59,120,38,41,86,77,120,23,154,77,202,41,181,120,59,120),
            line(4,60,121,60,135,180,135,180,121),arc(1,120,94,9),arc(5,79,100,5),arc(5,161,100,5)],
        heart: [arc(1,85,59,37,37,.8,1.95),arc(1,155,59,37,37,1.05,2.2),
            line(1,55,81,120,141,185,81),arc(1,85,59,26,26,1.06,1.39)],
        'ice cream': [line(4,80,72,120,146,160,72,80,72),arc(1,120,62,41,43,.93,2.07),
            line(4,97,78,132,120),line(4,144,78,109,120),line(4,125,78,103,103),
            line(5,99,50,103,55),line(2,137,40,142,37),line(3,123,57,130,57)],
        mushroom: [arc(1,120,85,72,65,1,2),line(1,48,85,192,85),
            line(0,106,85,93,132,106,141,134,141,147,132,134,85),arc(1,87,60,10),arc(1,124,40,10),arc(1,149,67,8)],
        robot: [line(0,73,43,167,43,167,127,73,127,73,43),line(0,120,43,120,21),
            arc(1,120,16,6),arc(2,98,73,10),arc(2,142,73,10),line(0,98,101,142,101,142,111,98,111,98,101),
            line(0,73,70,60,70,60,94,73,94),line(0,167,70,180,70,180,94,167,94)]
    };
    const aliases = { boat: ['sailboat','ship'], tree: ['pine','pinetree'], house: ['home'],
        car: ['automobile'], cat: ['kitten'], glasses: ['eyeglasses','spectacles','sunglasses'], pizza: ['pizzaslice'] };
    const normalize = text => text.toLowerCase().replace(/[\s-]/g, '');
    const matches = (word, guess) => [normalize(word), ...(aliases[word] || [])].includes(normalize(guess));


    // Compare outlines on a coarse, translation-independent grid. Computers
    // guess from the picture, without looking up the artist's prompt.
    function outline(marks) {
        const paths = marks.filter(m => m[0] !== '6').map(pointsOf);
        const points = paths.flat();
        if (!points.length) return [];
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
        const left = Math.min(...xs), top = Math.min(...ys);
        const w = Math.max(...xs)-left, h = Math.max(...ys)-top;
        if (w < 15 || h < 15) return [];
        const pixels = new Set();
        for (const path of paths) {
            let px = (path[0][0]-left)*14/w, py = (path[0][1]-top)*14/h;
            for (const [x,y] of path) {
                const dx = (x-left)*14/w-px, dy = (y-top)*14/h-py;
                const steps = Math.ceil(Math.hypot(dx,dy)) || 1;
                for (let j = 0; j <= steps; j++) {
                    pixels.add(Math.round(px+dx*j/steps) + Math.round(py+dy*j/steps)*20);
                }
                px += dx;
                py += dy;
            }
        }
        return [...pixels];
    }

    function coverage(a, b) {
        const all = new Set(b);
        return a.reduce((total,p) => total + (all.has(p) ? 1 :
            [-21,-20,-19,-1,1,19,20,21].some(d => all.has(p+d)) ? .65 : 0), 0) / a.length;
    }
    let outlines;
    function recognize(marks, tried) {
        const shape = outline(marks);
        if (shape.length < 15) return null;
        outlines ??= Object.entries(art).map(([name, picture]) => [name,outline(picture)]);
        let choice = null, best = .46;
        for (const [name,example] of outlines) {
            if (tried.includes(name)) continue;
            const score = (coverage(shape,example) + coverage(example,shape)) / 2;
            if (score > best) { best = score; choice = name; }
        }
        return choice;
    }

    function nextRound(s) {
        s.round++;
        s.artist = s.round % s.n;
        s.phase = 'play';
        s.word = s.deck.pop();
        s.end = Date.now() + seconds * 1000;
        s.hints = 0;
        s.strokes = [];
        s.solved = [];
        s.messages = [];
        s.tried = [];
        s.nextGuess = Date.now() + 7000;
        s.cooldown = Array(s.n).fill(0);
    }
    function initial(n, botSeats = []) {
        const deck = Object.keys(art);
        for (let i = deck.length-1; i > 0; --i) {
            const j = Math.floor(Math.random()*(i+1));
            [deck[i],deck[j]] = [deck[j],deck[i]];
        }
        const s = { n, deck, botSeats, scores: Array(n).fill(0), round:0, rounds:n <= 3 ? n*2 : n };
        nextRound(s);
        return s;
    }

    function reveal(s) {
        s.phase = 'reveal';
        s.end = Date.now() + revealTime * 1000;
    }

    function tick(s) {
        if (s.phase === 'done') return false;
        const left = s.end - Date.now();
        if (left <= 0) {
            if (s.phase === 'play') reveal(s);
            else if (s.round === s.rounds) s.phase = 'done';
            else nextRound(s);
            return true;
        }
        if (s.phase === 'play') {
            const hints = left < 18000 ? 2 : left < 37000 ? 1 : 0;
            if (hints !== s.hints) { s.hints = hints; return true; }
        }
        return false;
    }

    function turn(s) {
        return s.phase === 'play' ? [s.artist, ...s.scores.map((_,i) => i)
            .filter(i => i !== s.artist && !s.solved.includes(i))] : [];
    }

    function act(s, seat, action) {
        const now = Date.now();
        if (s.phase !== 'play' || now >= s.end || action?.round !== s.round || !turn(s).includes(seat)) return false;
        if (seat === s.artist) {
            if (action.type === 'stroke') {
                if (!valid(action.mark) || s.strokes.length >= maxMarks ||
                    s.strokes.join('').length + action.mark.length > maxInk) return false;
                s.strokes.push(action.mark);
            } else if (action.type === 'undo' && s.strokes.length) s.strokes.pop();
            else if (action.type === 'clear' && s.strokes.length) s.strokes = [];
            else if (action.type === 'pass') reveal(s);
            else return false;
            return true;
        }
        if (action.type !== 'guess' || typeof action.text !== 'string' || action.text.length > 36 ||
            now < s.cooldown[seat]) return false;
        const text = action.text.trim().replace(/\s+/g,' ');
        if (!text) return false;
        s.cooldown[seat] = now + 600;
        const correct = matches(s.word, text);
        if (s.botSeats[seat]) {
            s.tried.push(text);
            s.nextGuess = now + 5000;
        }
        if (correct) {
            const points = s.solved.length ? 7 : 10;
            s.scores[seat] += points;
            s.scores[s.artist] += s.solved.length ? 2 : 5;
            s.solved.push(seat);
            s.messages.unshift({ seat, points });
            if (s.solved.length === s.n-1) reveal(s);
            else s.end = Math.min(s.end, now + 9000);
        } else s.messages.unshift({ seat, text });
        s.messages.length = Math.min(s.messages.length,3);
        return true;
    }

    function bot(s, seat) {
        if (s.phase !== 'play') return null;
        if (seat === s.artist) {
            const mark = art[s.word][s.strokes.length];
            return mark ? { type:'stroke', mark, round:s.round } : null;
        }
        if (s.botSeats[s.artist] || s.solved.includes(seat) || Date.now() < s.nextGuess ||
            !s.strokes.length || s.tried.length >= 4) return null;
        const text = recognize(s.strokes, s.tried);
        return text ? { type:'guess', text, round:s.round } : null;
    }

    function view(s, seat) {
        const {round, rounds, artist, phase, scores, messages, strokes, solved} = s;
        const clue = artist === seat || phase !== 'play' ? s.word :
            s.word.split('').map((c,i) => c === ' ' || (s.hints && i === 0) ||
                (s.hints === 2 && i === s.word.length-1 && i > 2) ? c : '_').join('');
        return { round, rounds, artist, phase, clue, scores:scores.slice(), messages:messages.slice(),
            strokes:strokes.slice(), solved:solved.slice(), duration:Math.max(0,s.end-Date.now()) };
    }


    function paint(ctx, mark) {
        const path = pointsOf(mark);
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.lineWidth = widths[Number(mark[1])];
        ctx.strokeStyle = inks[Number(mark[0])];
        ctx.beginPath();
        ctx.moveTo(...path[0]);
        for (const [x,y] of path) ctx.lineTo(x,y);
        if (path.length === 1) ctx.lineTo(path[0][0]+.1,path[0][1]);
        ctx.stroke();
    }

    function mount(root) {
        root.innerHTML = '<section class="dg">' +
            '<div class="dg-head"><div><div class="dg-round"></div><strong class="dg-task"></strong></div>' +
            '<b class="dg-time"></b></div>' +
            '<section class="dg-pad"><div class="dg-word"></div>' +
            '<canvas width="960" height="640" aria-label="Shared sketchpad"></canvas></section>' +
            '<div class="dg-tools"><div class="dg-colors"></div>' +
            '<div class="dg-buttons"><button class="dg-size"></button><button class="dg-undo">Undo</button>' +
            '<button class="dg-clear">Clear</button><button class="dg-pass">Pass</button></div></div>' +
            '<form class="dg-form"><input maxlength="36" enterkeyhint="send" aria-label="Your guess" placeholder="Type a guess" autocomplete="off">' +
            '<button>Guess</button></form>' +
            '<div class="dg-notes" role="status"></div><div class="dg-players" aria-label="Scores"></div></section>';
        const $ = name => root.querySelector('.dg-' + name);
        const canvas = root.querySelector('canvas');
        const g = canvas.getContext('2d');
        g.scale(2,2);
        const input = root.querySelector('input');
        const ui = { $, canvas, input, color:0, size:1, points:[] };
        const inkNames = ['Ink','Coral','Blue','Green','Gold','Violet','Eraser'];
        function selectColor(i) {
            ui.color = i;
            [...$('colors').children].forEach((b,index) => b.setAttribute('aria-pressed',String(i === index)));
        }
        inks.forEach((ink,i) => {
            const swatch = document.createElement('button');
            swatch.style.setProperty('--brush',ink);
            swatch.title = inkNames[i];
            swatch.setAttribute('aria-label',inkNames[i]);
            if (i === 6) swatch.innerHTML = '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path d="M10 20L3 13 14 2 21 9 10 20H22M7 9L14 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
            swatch.onclick = () => selectColor(i);
            $('colors').append(swatch);
        });
        selectColor(0);
        const sizeLabel = () => { $('size').textContent = ['Fine','Pen','Bold'][ui.size]; };
        sizeLabel();
        $('size').title = 'Change brush width';
        $('size').onclick = () => { ui.size = (ui.size+1) % 3; sizeLabel(); };
        const send = action => ui.ctx.send({ ...action, round:ui.v.round });
        for (const type of ['undo','clear','pass']) {
            $(type).onclick = () => send({type});
        }
        $('form').onsubmit = e => {
            e.preventDefault();
            const text = input.value.trim();
            if (!text || !ui.canGuess) return;
            input.value = '';
            send({ type:'guess', text });
            if (ui.canGuess) input.focus({ preventScroll:true });
        };

        function currentMark() {
            return stroke(ui.color,ui.color === 6 ? 2 : ui.size,ui.points);
        }
        function draw() {
            g.clearRect(0,0,480,320);
            for (const mark of ui.v.strokes) paint(g,mark);
            if (ui.points.length) paint(g,currentMark());
        }
        ui.draw = draw;
        const bound = (v,limit) => Math.max(0,Math.min(limit,Math.round(v)));
        function addPoint(e) {
            if (e.pointerId !== ui.pointer) return;
            const r = canvas.getBoundingClientRect();
            const x = bound((e.clientX-r.left)*480/r.width,480);
            const y = bound((e.clientY-r.top)*320/r.height,320);
            const last = ui.points[ui.points.length-1];
            if (last && Math.hypot(last[0]-x,last[1]-y) < 2) return;
            if (ui.points.length === 200) ui.points = ui.points.filter((_,i) => i%2 === 0);
            ui.points.push([x,y]);
            draw();
        }
        canvas.onpointerdown = e => {
            if (!ui.canDraw || ui.pointer != null || e.button !== 0) return;
            canvas.setPointerCapture(e.pointerId);
            ui.pointer = e.pointerId;
            addPoint(e);
        };
        canvas.onpointermove = addPoint;
        canvas.onpointerup = e => {
            if (ui.pointer !== e.pointerId) return;
            addPoint(e);
            const mark = currentMark();
            ui.pointer = null;
            ui.points = [];
            if (ui.v.strokes.length >= maxMarks || ui.v.strokes.join('').length + mark.length > maxInk) {
                draw();
                $('task').textContent = 'Page full · Undo or clear';
                return;
            }
            send({ type:'stroke', mark });
        };
        canvas.onlostpointercapture = e => {
            if (ui.pointer === e.pointerId) {
                ui.pointer = null;
                ui.points = [];
                draw();
            }
        };
        return ui;
    }

    const screens = new WeakMap();
    function render(root, v, ctx) {
        let ui = screens.get(root);
        if (!ui || !root.contains(ui.canvas)) {
            ui = mount(root);
            screens.set(root,ui);
        }
        const { $, canvas, input } = ui;
        const active = v.phase === 'play';
        const done = v.phase === 'done';
        const canDraw = active && v.artist === ctx.me;
        const canGuess = active && !canDraw && !v.solved.includes(ctx.me);
        if (!active || ui.v?.round !== v.round || ui.ctx?.round !== ctx.round) {
            input.value = '';
            ui.pointer = null;
            ui.points = [];
        }
        Object.assign(ui, { v, ctx, canDraw, canGuess });
        const name = i => i === ctx.me ? 'You' : String(ctx.names[i] || 'Player ' + (i+1)).slice(0,18);
        $('round').textContent = done ? 'Final scores' : 'Round ' + v.round + ' / ' + v.rounds;
        const leaders = v.scores.map((_,i) => i).sort((a,b) => v.scores[b]-v.scores[a]);
        const tie = v.scores[leaders[0]] === v.scores[leaders[1]];
        const winner = leaders[0] === ctx.me ? 'You win!' : name(leaders[0]) + ' wins!';
        $('task').textContent = done ? (tie ? 'A tie!' : winner) : !active ? 'The answer was' :
            canDraw ? 'Draw this word' : !canGuess ? 'You got it!' : name(v.artist) + ' is drawing';
        $('word').textContent = v.clue;
        $('word').classList.toggle('dg-secret',active && !canDraw);
        $('tools').hidden = !canDraw;
        $('form').hidden = !canGuess;
        $('clear').disabled = $('undo').disabled = !v.strokes.length;
        canvas.classList.toggle('dg-active',canDraw);
        ui.draw();

        clearInterval(ui.timer);
        const timer = $('time');
        timer.hidden = done;
        if (!done) {
            const end = Date.now() + v.duration;
            function clock() {
                const left = Math.max(0,Math.ceil((end-Date.now())/1000));
                timer.textContent = left + 's';
                timer.classList.toggle('dg-rush',left <= 10);
                if (!left || !timer.isConnected || root.hidden) clearInterval(ui.timer);
            }
            ui.timer = setInterval(clock,250);
            clock();
        }
        $('notes').replaceChildren();
        if (!v.messages.length) {
            $('notes').textContent = !active ? 'No correct guesses this round.' : canDraw ?
                'Sketch without using letters or numbers.' : 'Watch the sketch and guess the word.';
        }
        for (const entry of v.messages) {
            const row = document.createElement('div');
            row.textContent = name(entry.seat) + (entry.points ? ' guessed it!  +' + entry.points : ' · ' + entry.text);
            if (entry.points) row.className = 'dg-got';
            $('notes').append(row);
        }
        $('players').classList.toggle('dg-final',done);
        $('players').replaceChildren();
        for (const i of leaders) {
            const chip = document.createElement('span');
            const score = document.createElement('b');
            chip.textContent = name(i);
            score.textContent = v.scores[i];
            chip.append(score);
            if (i === ctx.me) chip.className = 'dg-you';
            $('players').append(chip);
        }
    }

    window.mini = {
        id:'draw', title:'Draw & Guess', min:2, max:12,
        onLeave(s, seat) { s.botSeats[seat] = true; },
        help:'Take turns drawing a secret word. Use the palette, change brush width or erase. Avoid writing letters or numbers. Pass to skip a difficult word.\n\nType a guess before the minute runs out. First correct guess earns 10 points and gives the artist 5. Other players get 9 more seconds to score 7 points and give the artist 2.\n\nUp to three players draw twice each. Larger groups draw once each. In practice the computer draws and compares your sketches to a small collection of shapes.',
        initial, act, view, turn, bot, botDelay:850, tick, tickMs:1000,
        result:s => s.phase === 'done' ? 'Final scores' : null, render
    };
})();
