(() => {
    'use strict';

    // Red is uppercase and starts at the bottom. Rotate the view, never the board.
    const side = p => p === p.toUpperCase() ? 0 : 1;
    const row = i => Math.floor(i / 9);
    const col = i => i % 9;
    const inside = (x, y) => x >= 0 && x < 9 && y >= 0 && y < 10;
    const across = (team, y) => team ? y >= 5 : y <= 4;
    const colors = ['Red', 'Black'];
    const glyph = { K: '帥', A: '仕', E: '相', H: '馬', R: '車', C: '炮', P: '兵',
                    k: '將', a: '士', e: '象', h: '馬', r: '車', c: '砲', p: '卒' };
    const roles = { K: 'General', A: 'Advisor', E: 'Elephant', H: 'Horse', R: 'Chariot', C: 'Cannon', P: 'Soldier' };
    const hint = {
        K: 'One step along a palace line, never diagonally.',
        A: 'One diagonal step inside the palace.',
        E: 'Two diagonal steps on your side. The middle point must be clear.',
        H: 'One straight step, then one diagonal step. The first step must be clear.',
        R: 'Any distance along a clear row or column.',
        C: 'Move along a clear line. Jump exactly one piece to capture.',
        P: 'One step forward. After crossing the river, sideways moves are legal too.'
    };
    const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const diagonal = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
    const horses = [[1, 2], [-1, 2], [1, -2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
    const signature = (b, team) => team + b.map(p => p || '.').join('');

    function initial() {
        const board = [
            'rheakaehr', '.........', '.c.....c.', 'p.p.p.p.p', '.........',
            '.........', 'P.P.P.P.P', '.C.....C.', '.........', 'RHEAKAEHR'
        ].join('').split('').map(p => p === '.' ? '' : p);
        return { board, side: 0, check: false, last: null, ply: 0, outcome: null, history: [signature(board, 0)] };
    }

    // Look out from the general. Advisors and elephants cannot cross the river
    // to attack a general inside the other palace.
    function checked(b, team) {
        const king = b.indexOf(team ? 'k' : 'K');
        if (king < 0) return true;
        const x = col(king), y = row(king);
        for (const [dx, dy] of directions) {
            let screen = false;
            for (let d = 1; inside(x + dx * d, y + dy * d); d++) {
                const p = b[king + (dx + 9 * dy) * d];
                if (!p) continue;
                if (side(p) !== team) {
                    const kind = p.toUpperCase();
                    if (screen && kind === 'C') return true;
                    if (!screen && (kind === 'R' || (kind === 'K' && !dx))) return true;
                    if (!screen && d === 1 && kind === 'P' && dy !== (team ? -1 : 1)) return true;
                }
                if (screen) break;
                screen = true;
            }
        }
        for (const [dx, dy] of horses) {
            if (!inside(x + dx, y + dy)) continue;
            const from = king + dx + dy * 9;
            if (b[from] === (team ? 'H' : 'h') &&
                !b[from - Math.trunc(dx / 2) - 9 * Math.trunc(dy / 2)]) return true;
        }
        return false;
    }

    function legal(b, team, from) {
        const piece = b[from];
        if (!piece || side(piece) !== team) return [];
        const x = col(from), y = row(from), kind = piece.toUpperCase(), moves = [];
        function add(a, z) {
            if (!inside(a, z)) return;
            const to = a + z * 9;
            const target = b[to];
            if (target && (side(target) === team || target.toUpperCase() === 'K')) return;
            const next = b.slice();
            next[to] = piece;
            next[from] = '';
            if (!checked(next, team)) moves.push(to);
        }
        if (kind === 'K' || kind === 'A') {
            for (const [dx, dy] of kind === 'K' ? directions : diagonal) {
                if (Math.abs(x + dx - 4) <= 1 && Math.abs(y + dy - (team ? 1 : 8)) <= 1) add(x + dx, y + dy);
            }
        } else if (kind === 'E') {
            for (const [dx, dy] of diagonal) {
                if (!across(team, y + dy * 2) && !b[from + dx + 9 * dy]) add(x + dx * 2, y + dy * 2);
            }
        } else if (kind === 'H') {
            for (const [dx, dy] of horses) {
                if (!b[from + Math.trunc(dx / 2) + 9 * Math.trunc(dy / 2)]) add(x + dx, y + dy);
            }
        } else if (kind === 'P') {
            add(x, y + (team ? 1 : -1));
            if (across(team, y)) { add(x + 1, y); add(x - 1, y); }
        } else {
            for (const [dx, dy] of directions) {
                let screen = false;
                for (let a = x + dx, z = y + dy; inside(a, z); a += dx, z += dy) {
                    if (!b[a + 9 * z]) {
                        if (!screen) add(a, z);
                    } else if (kind === 'R' || screen) {
                        add(a, z);
                        break;
                    } else screen = true;
                }
            }
        }
        return moves;
    }

    const turn = s => s.outcome ? null : s.side;
    const canMove = (b, team) => b.some((p, i) => p && side(p) === team && legal(b, team, i).length);
    function act(s, seat, action) {
        const { from, to } = action || {};
        if (seat !== s.side || s.outcome || !Number.isInteger(from) || from < 0 || from >= 90 ||
            !Number.isInteger(to) || !legal(s.board, seat, from).includes(to)) return false;
        const b = s.board, piece = b[from], taken = b[to];
        s.last = { from, to, taken };
        b[to] = piece;
        b[from] = '';
        s.side = 1 - seat;
        s.ply++;
        s.check = checked(b, s.side);
        // No earlier position can recur after a capture or a forward soldier move.
        if (taken || (piece.toUpperCase() === 'P' && row(from) !== row(to))) s.history = [];
        const key = signature(b, s.side);
        s.history.push(key);
        s.quiet = taken ? 0 : (s.quiet || 0) + 1;
        if (!canMove(b, s.side)) s.outcome = colors[seat] + (s.check ? ' wins by checkmate' : ' wins by stalemate');
        else if (s.history.filter(k => k === key).length >= 3) s.outcome = 'Draw by repetition';
        else if (s.quiet >= 120) s.outcome = 'Draw after 60 moves without a capture';
        return true;
    }

    const values = { K: 1000, R: 95, H: 43, E: 20, A: 20, C: 46, P: 12 };
    const value = (p, i) => !p ? 0 : values[p.toUpperCase()] + (p.toUpperCase() === 'P' && across(side(p), row(i)) ? 13 : 0);
    function bot(s, seat) {
        if (s.outcome || seat !== s.side) return null;
        const b = s.board, rival = 1 - seat;
        let best = null, bestScore = -Infinity;
        for (let from = 0; from < 90; from++) {
            for (const to of legal(b, seat, from)) {
                const next = b.slice();
                next[to] = b[from];
                next[from] = '';
                let risk = -1;
                for (let i = 0; i < 90; i++) {
                    for (const reply of legal(next, rival, i)) risk = Math.max(risk, value(next[reply], reply));
                }
                if (risk < 0) return { from, to };
                const development = Math.abs(col(from) - 4) - Math.abs(col(to) - 4)
                    + (row(to) - row(from)) * (seat ? 1 : -1);
                const score = value(b[to], to) - risk + (checked(next, rival) ? 3 : 0) +
                    development * .45 + Math.random() * 2;
                if (score > bestScore) { best = { from, to }; bestScore = score; }
            }
        }
        return best;
    }

    function lines() {
        let path = 'M50 50H850V950H50ZM350 50l200 200m0 -200l-200 200M350 750l200 200m0 -200l-200 200';
        for (let i = 1; i < 9; i++) path += 'M50 ' + (50 + 100 * i) + 'h800';
        for (let i = 1; i < 8; i++) path += 'M' + (50 + 100 * i) + ' 50v400m0 100v400';
        for (const y of [2, 3, 6, 7]) {
            for (const x of y === 2 || y === 7 ? [1, 7] : [0, 2, 4, 6, 8]) {
                for (const [a, z] of diagonal) {
                    if (x + a < 0 || x + a > 8) continue;
                    path += 'M' + (50 + x * 100 + a * 24) + ' ' + (50 + y * 100 + z * 9)
                        + 'h' + (-15 * a) + 'v' + (15 * z);
                }
            }
        }
        return '<svg aria-hidden="true" viewBox="0 0 900 1000"><path d="' + path +
            '" fill="none" stroke="#8b5528" stroke-width="2.6"/>' +
            '<text x="250" y="521">楚 河</text><text x="650" y="521">漢 界</text></svg>';
    }

    const coordinate = i => 'abcdefghi'[col(i)] + (10 - row(i));
    let selection = null, previous = null;
    function render(root, s, ctx) {
        const key = [ctx.round, ctx.me, s.ply, s.side].join('/');
        if (key !== previous) selection = null;
        previous = key;
        const mine = ctx.me === turn(s);
        const flip = ctx.me === 1;
        const logical = i => flip ? 89 - i : i;
        if (!root.querySelector('.xq-grid')) {
            root.innerHTML = '<section class="xq"><div class="xq-info"><div class="xq-sides"></div>' +
                '<div class="xq-turn" role="status"></div><div class="xq-note"></div></div>' +
                '<div class="xq-board">' + lines() + '<div class="xq-grid" role="group" aria-label="Xiangqi board"></div></div></section>';
            const grid = root.querySelector('.xq-grid');
            for (let i = 0; i < 90; i++) {
                const cell = document.createElement('button');
                cell.type = 'button';
                cell.className = 'xq-cell';
                cell.innerHTML = '<span aria-hidden="true"></span>';
                grid.append(cell);
            }
        }
        const players = root.querySelector('.xq-sides');
        players.replaceChildren();
        for (const seat of [0, 1]) {
            const label = document.createElement('div');
            label.className = 'xq-side xq-' + colors[seat].toLowerCase();
            label.classList.toggle('active', seat === turn(s));
            label.textContent = colors[seat] + ' · ' + (ctx.me === seat ? 'You' : ctx.names[seat]);
            players.append(label);
        }
        const status = root.querySelector('.xq-turn');
        status.textContent = s.outcome || ((mine ? 'Your turn' : colors[s.side] + ' to move') + (s.check ? ' · Check' : ''));
        const grid = root.querySelector('.xq-grid');
        const note = root.querySelector('.xq-note');
        const cells = Array.from(grid.children);
        let focused = Math.max(0, cells.findIndex(c => c.tabIndex === 0));
        if (!grid.contains(document.activeElement)) focused = 76;

        function draw() {
            const targets = selection === null ? [] : legal(s.board, s.side, selection);
            const piece = s.board[selection]?.toUpperCase();
            if (piece) {
                note.textContent = roles[piece] + ' · ' + (targets.length ? hint[piece] : 'No legal moves. Select another piece.');
            } else if (s.last) {
                const { from, to, taken } = s.last;
                note.textContent = roles[s.board[to].toUpperCase()] + ' ' + coordinate(from) + ' → ' +
                    coordinate(to) + (taken ? ' · Took ' + roles[taken.toUpperCase()].toLowerCase() : '');
            } else {
                note.textContent = mine ? 'Select a red piece to see its legal moves.' : 'Red moves first. Your pieces are at the bottom.';
            }
            cells.forEach((cell, display) => {
                const i = logical(display), p = s.board[i], team = p ? side(p) : null;
                const target = targets.includes(i);
                cell.dataset.index = i;
                cell.tabIndex = display === focused ? 0 : -1;
                cell.classList.toggle('red', team === 0);
                cell.classList.toggle('black', team === 1);
                cell.classList.toggle('last', i === s.last?.to || i === s.last?.from);
                cell.classList.toggle('alert', s.check && p === (s.side ? 'k' : 'K'));
                cell.classList.toggle('target', target);
                cell.setAttribute('aria-pressed', String(i === selection));
                cell.setAttribute('aria-disabled', String(!mine || (team !== ctx.me && !target)));
                cell.setAttribute('aria-label', coordinate(i) + (p ? ' ' + colors[team] + ' ' + roles[p.toUpperCase()] : '') +
                    (target ? ', legal destination' : ''));
                cell.firstChild.textContent = glyph[p] || '';
            });
        }
        grid.onclick = event => {
            const cell = event.target.closest('.xq-cell');
            if (!mine || !cell) return;
            const i = Number(cell.dataset.index);
            if (selection !== null && legal(s.board, s.side, selection).includes(i)) {
                const from = selection;
                selection = null;
                draw();
                ctx.send({ from, to: i });
                return;
            }
            selection = selection !== i && s.board[i] && side(s.board[i]) === ctx.me ? i : null;
            draw();
        };
        grid.onfocusin = event => {
            const i = cells.indexOf(event.target);
            if (i < 0) return;
            cells[focused].tabIndex = -1;
            focused = i;
            cells[i].tabIndex = 0;
        };
        grid.onkeydown = event => {
            if (event.key === 'Escape') { selection = null; draw(); return; }
            const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[event.key];
            if (!delta) return;
            event.preventDefault();
            const next = focused + delta;
            if (Math.abs(delta) === 1 && row(next) !== row(focused)) return;
            cells[next]?.focus();
        };
        draw();
    }

    window.mini = {
        id: 'xiangqi', title: 'Chinese Chess', min: 2, max: 2,
        help: 'Red starts. Select one of your pieces, then a marked destination. A ring marks a capture. Select the piece again to cancel.\n\n' +
            'Trap the other general to win. You also win if your opponent has no legal move. Generals may never face each other down an open file.\n\n' +
            '帥 將  General · ' + hint.K + '\n仕 士  Advisor · ' + hint.A + '\n相 象  Elephant · ' + hint.E +
            '\n馬  Horse · ' + hint.H + '\n車  Chariot · ' + hint.R + '\n炮 砲  Cannon · ' + hint.C + '\n兵 卒  Soldier · ' + hint.P +
            '\n\nThis casual version draws on the third occurrence of a position or after 60 full moves without a capture.',
        initial,
        view: ({ history, ...position }) => position,
        act, turn, bot, result: s => s.outcome, render
    };
})();
