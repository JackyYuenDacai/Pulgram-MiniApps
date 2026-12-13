'use strict';
(() => {
    const W = 28, H = 28;
    const dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0];
    const colors = ['#c2f458','#ff8968','#72d6ff','#d5a8ff','#ffcd55','#4bddbc','#ff8fc9','#a2a9ff','#eee6be','#5ff178'];
    const x = p => p % W, y = p => Math.floor(p / W);
    function step(head, dir) {
        const a = x(head) + dx[dir], b = y(head) + dy[dir];
        return a < 0 || b < 0 || a >= W || b >= H ? -1 : b * W + a;
    }
    function refill(s) {
        const used = new Set([...s.food, ...s.snakes.flatMap(p => p.body)]);
        const free = [];
        for (let i = 0; i < W * H; i++) if (!used.has(i)) free.push(i);
        while (free.length && s.food.length < 7 + s.snakes.length) {
            s.food.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
        }
    }
    function initial(n) {
        const starts = [[5,5,1],[22,22,3],[22,5,2],[5,22,0],[13,4,2],[14,23,0],
            [4,13,1],[23,14,3],[9,18,1],[18,9,3]];
        const snakes = starts.slice(0,n).map(([col,row,dir]) => {
            const head = col + row * W, delta = dx[dir] + W * dy[dir];
            return { body:[head,head-delta,head-2*delta],dir,score:0 };
        });
        const s = { snakes, food:[], queue:snakes.map(() => []), phase:'ready', count:0, frame:0, winner:null };
        refill(s);
        return s;
    }
    function act(s, i, a) {
        const p = s.snakes[i];
        if (!p?.body.length || !a || s.winner !== null) return false;
        if (a.start === true && i === 0 && s.phase === 'ready') {
            s.phase = 'countdown';
            s.count = 15;
            return true;
        }
        if (!['countdown','running'].includes(s.phase) || ![0,1,2,3].includes(a.dir)) return false;
        const queue = s.queue[i];
        const prev = queue.length ? queue[queue.length-1] : p.dir;
        if (queue.length >= 2 || a.dir % 2 === prev % 2) return false;
        queue.push(a.dir);
        return true;
    }

    // Weigh reachable space as well as food, so a bot avoids short dead ends.
    function bot(s, i, blocked) {
        const p = s.snakes[i];
        let best = -Infinity, pick = p.dir;
        for (let dir = 0; dir < 4; dir++) {
            const next = step(p.body[0],dir);
            if ((dir + 2) % 4 === p.dir || next < 0 || blocked.has(next)) continue;
            const area = new Set([next]);
            for (const cell of area) {
                if (area.size >= 28) break;
                for (let d = 0; d < 4; d++) {
                    const at = step(cell,d);
                    if (at >= 0 && !blocked.has(at)) area.add(at);
                }
            }
            const distance = Math.min(W + H, ...s.food.map(at => Math.abs(x(at)-x(next)) + Math.abs(y(at)-y(next))));
            const score = Math.min(28,area.size) - distance + Math.random() * 1.25;
            if (score > best) { best = score; pick = dir; }
        }
        return pick;
    }

    function tick(s, bots) {
        if (s.phase === 'ready' || s.phase === 'ended') return false;
        if (s.phase === 'countdown') {
            if (--s.count === 0) s.phase = 'running';
            return s.count % 5 === 0 || s.count === 14;
        }
        const occupied = new Set(s.snakes.flatMap(p => p.body));
        const heads = s.snakes.map((p, i) => {
            if (!p.body.length) return -1;
            p.dir = bots[i] ? bot(s, i, occupied) : (s.queue[i].shift() ?? p.dir);
            return step(p.body[0],p.dir);
        });
        // All snakes move at once. A tail vacates its square unless its owner eats.
        s.snakes.forEach((p,i) => {
            if (p.body.length && !s.food.includes(heads[i])) occupied.delete(p.body[p.body.length-1]);
        });
        s.snakes.forEach((p, i) => {
            const head = heads[i];
            if (!p.body.length) return;
            if (head < 0 || occupied.has(head) || heads.indexOf(head) !== heads.lastIndexOf(head)) {
                p.body = [];
                return;
            }
            p.body.unshift(head);
            const fruit = s.food.indexOf(head);
            if (fruit >= 0) { p.score++; s.food.splice(fruit,1); }
            else p.body.pop();
        });
        s.frame++;
        refill(s);
        const alive = s.snakes.map((p,i) => p.body.length ? i : -1).filter(i => i >= 0);
        if (alive.length <= 1 || s.frame >= 450) {
            s.phase = 'ended';
            const best = Math.max(...alive.map(i => s.snakes[i].score));
            const leaders = alive.filter(i => s.snakes[i].score === best);
            s.winner = leaders.length === 1 ? leaders[0] : -1;
        }
        return true;
    }

    function paint(canvas, s, me) {
        const g = canvas.getContext('2d');
        const unit = canvas.width / W;
        g.setTransform(unit,0,0,unit,0,0);
        g.fillStyle = '#101f32';
        g.fillRect(0,0,W,H);
        for (let i=0;i<W*H;i++) {
            g.fillStyle = (x(i)+y(i))%2 ? '#14273a' : '#152c3e';
            g.fillRect(x(i)+.035,y(i)+.035,.93,.93);
        }
        function dot(a,b,r,color) {
            g.beginPath(); g.arc(a,b,r,0,Math.PI*2); g.fillStyle=color; g.fill();
        }
        for (const p of s.food) {
            dot(x(p)+.5,y(p)+.5,.68,'#ff796124');
            dot(x(p)+.5,y(p)+.5,.335,'#ff6577');
            dot(x(p)+.41,y(p)+.4,.10,'#ffe2ac');
            dot(x(p)+.66,y(p)+.18,.11,'#a6ef99');
        }
        s.snakes.forEach(({body,dir},i) => {
            if (!body.length) return;
            const tint = colors[i];
            g.lineJoin = 'round';
            g.lineCap = 'round';
            g.lineWidth = .82;
            g.strokeStyle = tint;
            g.beginPath();
            for (const p of body) g.lineTo(x(p)+.5,y(p)+.5);
            g.stroke();
            body.forEach(p=>dot(x(p)+.5,y(p)+.5,.19,'#0718281c'));
            const a=x(body[0])+.5, b=y(body[0])+.5;
            dot(a,b,.57,tint);
            if (me === i) {
                g.strokeStyle = '#fff'; g.lineWidth=.09;
                g.beginPath(); g.arc(a,b,.73,0,Math.PI*2); g.stroke();
            }
            for (const side of [-.23,.23]) {
                const cx=a+dx[dir]*.19+dy[dir]*side, cy=b+dy[dir]*.19+dx[dir]*side;
                dot(cx,cy,.19,'white');
                dot(cx+dx[dir]*.065,cy+dy[dir]*.065,.105,'#0a1325');
            }
        });
    }

    let unbind;
    function setup(root, ctx) {
        root.innerHTML = `<div class="sn-wrap">
            <div class="sn-hud"><strong></strong><span></span></div>
            <div class="sn-grid"><canvas width="840" height="840" aria-label="Snake arena. Swipe or use arrow keys to steer."></canvas>
                <div class="sn-cover"><b></b><small></small><button>Start round</button></div>
            </div>
            <div class="sn-turns" aria-label="Direction controls"></div>
            <div class="sn-ranks"></div>
        </div>`;
        const controls = root.querySelector('.sn-turns');
        const turn = dir => ctx.send({dir});
        for (const dir of [3,0,2,1]) {
            const b = document.createElement('button');
            b.setAttribute('aria-label',['Up','Right','Down','Left'][dir]);
            b.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4"><path d="M12 3v18m-7-11 7-7 7 7"/></svg>';
            b.firstChild.style.transform = 'rotate(' + dir*90 + 'deg)';
            b.onclick = () => turn(dir);
            controls.append(b);
        }
        root.querySelector('.sn-cover button').onclick = () => ctx.send({start:true});
        const canvas = root.querySelector('canvas');
        let anchor;
        canvas.onpointerdown = e => {
            canvas.setPointerCapture(e.pointerId);
            anchor = [e.clientX,e.clientY,e.pointerId];
        };
        canvas.onpointermove = e => {
            if (anchor?.[2] !== e.pointerId) return;
            const a=e.clientX-anchor[0], b=e.clientY-anchor[1];
            if (Math.max(Math.abs(a),Math.abs(b)) < 12) return;
            turn(Math.abs(a)>Math.abs(b) ? a<0?3:1 : b<0?0:2);
            anchor = [e.clientX,e.clientY,e.pointerId];
        };
        canvas.onlostpointercapture = () => { anchor=null; };
        function key(e) {
            if (document.querySelector('dialog[open]') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
            const dir = ['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','w','d','s','a'].indexOf(e.key);
            if (dir >= 0) { e.preventDefault(); turn(dir%4); }
        }
        window.addEventListener('keydown',key);
        unbind = () => window.removeEventListener('keydown',key);
    }
    function render(root, s, ctx) {
        if (!root.firstChild) setup(root,ctx);
        const $ = q => root.querySelector(q);
        paint($('canvas'), s, ctx.me);
        const you = s.snakes[ctx.me];
        $('.sn-hud strong').textContent = (you.body.length ? 'Your score' : 'Out · Score') + '  ' + you.score;
        $('.sn-hud strong').style.color=colors[ctx.me];
        $('.sn-hud span').textContent = s.snakes.filter(p=>p.body.length).length + ' alive · ' + Math.ceil((450-s.frame)/5) + 's';
        $('.sn-cover').hidden = !['ready','countdown'].includes(s.phase);
        $('.sn-cover b').textContent = s.phase === 'ready' ? 'Find your snake' : Math.ceil(s.count/5);
        $('.sn-cover small').textContent = s.phase === 'ready' && ctx.me ? 'Waiting for the host' : 'White ring · Swipe or use the arrows';
        $('.sn-cover button').hidden = s.phase !== 'ready' || ctx.me !== 0;
        $('.sn-ranks').replaceChildren(...s.snakes.map((p,i)=>{
            const tag = document.createElement('span');
            tag.textContent = (i+1) + ' · ' + ctx.names[i] + '  ' + p.score;
            tag.style.color = colors[i];
            if (!p.body.length) tag.style.opacity='.5';
            return tag;
        }));
    }
    window.mini = { id:'snake', title:'Multiplayer Snake', min:2, max:10, realtime:true,
        initial, act, tick, tickMs:200, turn:()=>null, render, cleanup:()=>unbind?.(),
        view:({queue,...shared})=>shared,
        result:s=>s.winner === null ? null : s.winner < 0 ? 'Tie game' : 'Snake ' + (s.winner + 1) + ' wins!',
        help:'Your head has a white ring. Swipe, use the arrows or press WASD to turn. You cannot reverse into yourself.\n\nCollect fruit to grow. Avoid the walls and every snake, including your tail. Last survivor wins, or the highest-scoring survivor after 90 seconds.'
    };
})();
