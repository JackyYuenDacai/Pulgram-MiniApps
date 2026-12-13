// Four-seat, single-hand Mahjong. Tiles 0–26 are three suits in rank order.
// Winds and dragons occupy 27–33. Only the host keeps the wall and all hands.
(() => {
    'use strict';

    const winds = ['East', 'South', 'West', 'North'];
    const honors = ['East wind', 'South wind', 'West wind', 'North wind', 'Red dragon', 'Green dragon', 'White dragon'];
    const rank = tile => tile % 9 + 1;
    const name = tile => tile < 27 ? rank(tile) + ' ' + ['Dots', 'Bamboo', 'Characters'][Math.floor(tile / 9)] : honors[tile - 27];
    const order = (a, b) => a - b;
    const seats = create => winds.map((_, seat) => create(seat));

    function initial() {
        const wall = Array.from({ length: 136 }, (_, i) => i % 34);
        for (let i = wall.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [wall[i], wall[j]] = [wall[j], wall[i]];
        }
        const state = {
            wall, hands: seats(() => wall.splice(-13).sort(order)), open: seats(() => []),
            river: [], claims: [], phase: 'discard', active: 0, winner: null, drawn: null
        };
        draw(state, 0);
        return state;
    }

    function draw(s, seat) {
        if (!s.wall.length) {
            s.phase = 'done';
            s.active = null;
            return;
        }
        s.phase = 'discard';
        s.active = seat;
        s.drawn = s.wall.pop();
        s.hands[seat].push(s.drawn);
        s.hands[seat].sort(order);
    }

    // Remove one valid set containing the leftmost tile, then solve the rest.
    // A run can never include an honor or bridge two numbered suits.
    function partitions(tiles) {
        if (!tiles.length) return true;
        const [first, second, third] = tiles;
        if (first === third && partitions(tiles.slice(3))) return true;
        if (first >= 27 || rank(first) > 7) return false;
        const tail = tiles.slice(1);
        for (const tile of [first + 1, first + 2]) {
            const i = tail.indexOf(tile);
            if (i < 0) return false;
            tail.splice(i, 1);
        }
        return partitions(tail);
    }

    function complete(tiles, exposed) {
        if (tiles.length !== 14 - 3 * exposed) return false;
        const hand = tiles.slice().sort(order);
        if (!exposed && new Set(hand).size === 7 && hand.every((t, i) => i % 2 || t === hand[i + 1])) return true;
        for (let i = 0; i < hand.length - 1; i++) {
            if (hand[i] !== hand[i + 1] || hand[i] === hand[i - 1]) continue;
            if (partitions([...hand.slice(0, i), ...hand.slice(i + 2)])) return true;
        }
        return false;
    }

    const last = items => items[items.length - 1];

    function claimsFor(s, from, tile) {
        const wins = [], pungs = [], chows = [];
        for (let offset = 1; offset <= 3; offset++) {
            const seat = (from + offset) % 4;
            const hand = s.hands[seat];
            if (complete([...hand, tile], s.open[seat].length)) wins.push({ seat, choices: [{ type: 'win' }] });
            if (!s.wall.length) continue;
            if (hand.filter(t => t === tile).length >= 2) pungs.push({ seat, choices: [{ type: 'pung' }] });
            if (offset !== 1 || tile >= 27) continue;
            for (let start = tile - 2; start <= tile; start++) {
                if (start < 0 || rank(start) > 7) continue;
                if ([start, start + 1, start + 2].every(t => t === tile || hand.includes(t))) {
                    chows.push({ type: 'chow', start });
                }
            }
        }
        if (chows.length) pungs.push({ seat: (from + 1) % 4, choices: chows });
        return [...wins, ...pungs];
    }

    function resolve(s) {
        if (s.claims.length) {
            s.phase = 'claim';
            s.active = s.claims[0].seat;
        } else draw(s, (last(s.river).seat + 1) % 4);
    }

    function canWin(s, seat) {
        return s.drawn !== null && complete(s.hands[seat], s.open[seat].length);
    }

    function win(s, seat) {
        s.winner = seat;
        s.phase = 'done';
        s.active = null;
        s.claims = [];
    }

    function act(s, seat, action) {
        if (s.phase === 'done' || seat !== s.active || !action) return false;
        const hand = s.hands[seat];
        if (s.phase === 'discard') {
            if (action.type === 'win' && canWin(s, seat)) {
                win(s, seat);
                return true;
            }
            if (action.type !== 'discard' || !hand.includes(action.tile)) return false;
            hand.splice(hand.indexOf(action.tile), 1);
            s.drawn = null;
            s.river.push({ seat, tile: action.tile });
            s.claims = claimsFor(s, seat, action.tile);
            resolve(s);
            return true;
        }

        if (action.type === 'pass') {
            s.claims.shift();
            resolve(s);
            return true;
        }
        const choice = s.claims[0].choices.find(c => c.type === action.type &&
            (c.type !== 'chow' || c.start === action.start));
        if (!choice) return false;
        const { tile } = s.river.pop();
        if (choice.type === 'win') {
            hand.push(tile);
            hand.sort(order);
            win(s, seat);
        } else {
            const meld = choice.type === 'pung' ? [tile, tile, tile] : [choice.start, choice.start + 1, choice.start + 2];
            // Add the claimed tile temporarily so exactly the other two come from the hand.
            hand.push(tile);
            for (const t of meld) hand.splice(hand.indexOf(t), 1);
            s.open[seat].push(meld);
            s.phase = 'discard';
            s.claims = [];
        }
        return true;
    }

    function result(s) {
        if (s.phase !== 'done') return null;
        if (s.winner === null) return 'Draw · Empty wall';
        return winds[s.winner] + ' wins · ' + (s.drawn === null ? 'Discard' : 'Self-draw');
    }

    function view(s, seat) {
        const mine = s.active === seat;
        const hand = s.hands[seat]?.slice() || [];
        const drawn = mine ? s.drawn : null;
        if (drawn !== null) hand.push(...hand.splice(hand.indexOf(drawn), 1));
        return {
            active: s.active, phase: s.phase, outcome: result(s), winner: s.winner,
            left: s.wall.length, counts: s.hands.map(h => h.length), hand, drawn,
            open: s.open.map(groups => groups.map(group => group.slice())),
            river: s.river.map(d => ({ ...d })),
            choices: mine && s.phase === 'claim' ? s.claims[0].choices.map(c => ({ ...c })) : [],
            canWin: mine && s.phase === 'discard' && canWin(s, seat)
        };
    }

    // Keep sets and pairs. Between singles prefer those with several routes to a run.
    // Evaluate only tiles in the player's hand, never the hidden wall or rivals' hands.
    function bot(s, seat) {
        if (s.phase === 'done' || s.active !== seat) return null;
        const hand = s.hands[seat];
        const count = Array(34).fill(0);
        for (const tile of hand) count[tile]++;
        const pairs = count.filter(n => n === 2).length;
        if (s.phase === 'claim') {
            const options = s.claims[0].choices;
            if (options[0].type === 'win') return { type: 'win' };
            const tile = last(s.river).tile;
            if (pairs >= 5 || count[tile] === 3) return { type: 'pass' };
            if (options[0].type === 'pung') return { type: 'pung' };
            const cost = c => [c.start, c.start + 1, c.start + 2]
                .reduce((sum, t) => sum + (tile !== t && count[t] >= 2 ? count[t] : 0), 0);
            const best = options.slice().sort((a,b) => cost(a) - cost(b))[0];
            return cost(best) > 2 ? { type: 'pass' } : { ...best };
        }
        if (canWin(s, seat)) return { type: 'win' };
        function value(tile) {
            const near = offset => tile < 27 && rank(tile) + offset >= 1 &&
                rank(tile) + offset <= 9 && count[tile + offset] > 0;
            let score = [0, 0, 9, 19, 4][count[tile]];
            if (tile >= 27) return score;
            if ((near(-2) && near(-1)) || (near(-1) && near(1)) || (near(1) && near(2))) score += 13;
            score += (near(-1) + near(1)) * 3 + near(-2) + near(2);
            return score + Math.min(rank(tile), 10 - rank(tile)) / 10;
        }
        const tile = hand.reduce((a, b) => value(a) <= value(b) ? a : b);
        return { type: 'discard', tile };
    }

    // Hand-drawn tile faces keep ranks and suits visible even when the WebView
    // does not have a font for the Unicode Mahjong block.
    const red = '#b43632', blue = '#185181', green = '#08725b';
    const layouts = [
        [], [[1,1]], [[1,0],[1,2]], [[0,0],[1,1],[2,2]],
        [[0,0],[0,2],[2,0],[2,2]],
        [[0,0],[0,2],[1,1],[2,0],[2,2]],
        [[0,0],[0,1],[0,2],[2,0],[2,1],[2,2]],
        [[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[2,2]],
        [[0,0],[1,0],[2,0],[0,1],[2,1],[0,2],[1,2],[2,2]],
        [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]
    ];
    const ideograms = [
        'M6 14h29', 'M9 7h23M5 21h30', 'M8 4h25M11 14h19M5 24h31',
        'M7 25V4h27v21M8 22h25M17 5q1 8-6 12M24 5v9q0 3 5 2',
        'M7 4h27M17 4l-4 19M9 13h20v11M5 24h31',
        'M19 3l4 4M5 11h31M16 15l-8 10M26 15l9 10',
        'M6 15l29-5M18 3v16q0 6 13 4l2-5',
        'M14 7Q14 17 5 25M24 4Q25 17 35 24',
        'M7 10h21l-2 10q0 7 9 3l1-5M17 3q0 16-11 22'
    ];
    const honorInk = [
        'M6 5h28M20 1v30M10 18V10h20v8zM10 14h20M20 18Q14 26 4 29M20 18q7 8 16 10',
        'M6 5h28M20 1v10M8 31V11h24v19h-4M15 14l2 4M25 14l-2 4M13 19h14M14 24h12M20 19v10',
        'M5 4h30M8 30V11h24v19M8 27h24M17 4v9q0 7-5 9M23 4v14q0 3 5 2',
        'M15 2v28M6 12h9M5 27l10-5M24 2v23q1 7 10 3l1-7M24 14l10-6',
        'M8 23V9h24v14M8 21h24M20 1v30',
        'M20 1v8M12 9l2-6M7 10h28M18 10Q16 22 6 29M18 15h12Q27 26 12 30M16 18q5 9 18 12',
        'M8 3h24v26H8zM12 7h16v18H12z'
    ];

    function tileArt(tile) {
        const number = rank(tile);
        const label = tile < 27 ? number : ['E','S','W','N','R','G','W'][tile - 27];
        const ink = tile === 31 ? red : tile === 32 ? green : blue;
        let art = '<text x="3" y="14" fill="' + ink + '" font-family="sans-serif" font-size="15" font-weight="800">' + label + '</text>';
        if (tile >= 27) {
            art += '<path transform="translate(1 18)" d="' + honorInk[tile - 27] + '" stroke="' + ink + '" stroke-width="2.7"/>';
        } else if (tile >= 18) {
            art += '<path transform="translate(13 2) scale(.68 .75)" d="' + ideograms[number - 1] + '" stroke="' + blue + '" stroke-width="3.8"/>' +
                '<path d="M8 28h26M19 28q0 16-11 22M19 35h11q-1 15-4 15l-5-2" stroke="' + red + '" stroke-width="3.2"/>';
        } else {
            for (const [i, j] of layouts[number]) {
                const x = 21 + (i - 1) * 11, y = 34 + (j - 1) * 12;
                const color = i === 1 && j === 1 ? red : tile >= 9 || j === 1 ? green : blue;
                if (tile < 9) {
                    const r = number === 1 ? 13 : number < 6 ? 6 : 4;
                    art += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" stroke="' + color + '" stroke-width="2.4"/>' +
                        '<circle cx="' + x + '" cy="' + y + '" r="' + (r / 2.2) + '" fill="' + color + '"/>';
                } else {
                    const scale = number === 1 ? 2.65 : number < 6 ? 1.24 : 1;
                    art += '<path transform="translate(' + x + ' ' + y + ') scale(' + scale +
                        ')" d="M0 -4v8M-2 -4h4M-2 0h4M-2 4h4" stroke="' + color + '" stroke-width="2.5"/>';
                }
            }
        }
        return '<svg viewBox="0 0 42 56" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">' + art + '</svg>';
    }

    const faces = Array.from({ length: 34 }, (_, tile) => tileArt(tile));

    function element(parent, tag, css, text) {
        const el = document.createElement(tag);
        el.className = 'mj-' + css;
        if (text !== undefined) el.textContent = text;
        parent.append(el);
        return el;
    }

    function face(parent, tile, interactive = false) {
        const el = element(parent, interactive ? 'button' : 'span', 'tile');
        el.setAttribute('aria-label', name(tile));
        if (interactive) el.type = 'button';
        else el.setAttribute('role', 'img');
        el.innerHTML = faces[tile];
        return el;
    }

    function paintMelds(parent, groups) {
        if (!groups.length) return;
        const melds = element(parent, 'div', 'melds');
        for (const group of groups) {
            const meld = element(melds, 'div', 'meld');
            group.forEach(tile => face(meld, tile));
        }
    }

    function render(root, v, ctx) {
        const me = ctx.me;
        const myTurn = v.active === me && !v.outcome;
        const canDiscard = myTurn && v.phase === 'discard';
        const latest = last(v.river);
        root.replaceChildren();
        const app = element(root, 'div', 'app');
        const table = element(app, 'div', 'felt');
        const top = element(table, 'div', 'top');
        element(top, 'span', 'kicker', 'Four winds');
        element(top, 'span', 'remaining', v.left + ' tiles left');
        const seatsRow = element(table, 'div', 'seats');
        for (const offset of [3, 2, 1]) {
            const seat = (me + offset) % 4;
            const card = element(seatsRow, 'div', 'player');
            if (seat === v.active || seat === v.winner) card.classList.add('mj-active');
            const info = element(card, 'div', 'seatline');
            element(info, 'span', 'wind', winds[seat]);
            element(info, 'span', 'count', v.counts[seat]);
            element(card, 'div', 'nickname', ctx.names[seat] || winds[seat]);
            paintMelds(card, v.open[seat]);
        }

        const center = element(table, 'div', 'center');
        if (latest) {
            element(center, 'div', 'caption', winds[latest.seat] + ' discarded ' + name(latest.tile));
            const pool = element(center, 'div', 'pool');
            pool.setAttribute('aria-label', 'Discard pile, oldest first');
            for (const discard of v.river) {
                const tile = face(pool, discard.tile);
                tile.setAttribute('aria-label', winds[discard.seat] + ' discarded ' + name(discard.tile));
            }
            pool.scrollTop = pool.scrollHeight;
        } else {
            const sample = element(center, 'div', 'example');
            for (const tile of [10,11,12]) face(sample, tile);
            element(center, 'div', 'caption', 'Example run · 2, 3, 4 Bamboo');
        }
        const status = element(table, 'div', 'status');
        status.setAttribute('role', 'status');
        const label = v.outcome || (myTurn ? (canDiscard ? 'Your turn' : 'Claim this tile?')
            : winds[v.active] + (v.phase === 'claim' ? ' can claim' : ' to discard'));
        element(status, 'strong', 'state', label);
        element(status, 'span', 'seat', 'You · ' + winds[me]);
        paintMelds(table, v.open[me]);

        const hand = element(app, 'div', 'hand');
        const footer = element(app, 'div', 'footer');
        let selected = null;
        const hint = element(footer, 'span', 'hint', canDiscard ? 'Choose a tile' : 'Tap a tile to inspect');
        function action(label, input, secondary = false) {
            const button = element(footer, 'button', secondary ? 'pass' : 'action', label);
            button.type = 'button';
            button.dataset.action = input.type;
            button.onclick = () => ctx.send(input);
            return button;
        }
        let discard;
        if (canDiscard) {
            if (v.canWin) {
                hint.hidden = true;
                action('Declare win', { type: 'win' });
            }
            discard = action('Discard', { type: 'discard' }, v.canWin);
            discard.disabled = true;
            discard.onclick = () => {
                if (selected !== null) ctx.send({ type: 'discard', tile: v.hand[selected] });
            };
        } else if (myTurn) {
            hint.hidden = true;
            for (const choice of v.choices) {
                const title = choice.type === 'win' ? 'Declare win' : choice.type === 'pung' ? 'Pung' :
                    'Chow ' + rank(choice.start) + '–' + (rank(choice.start) + 2);
                action(title, choice);
            }
            action('Pass', { type: 'pass' }, true);
        }

        v.hand.forEach((tile, index) => {
            const button = face(hand, tile, true);
            button.dataset.tile = tile;
            button.setAttribute('aria-pressed', 'false');
            if (index === v.hand.length - 1 && v.drawn !== null) {
                button.classList.add('mj-fresh');
                button.setAttribute('aria-label', name(tile) + ', just drawn');
            }
            button.onclick = () => {
                if (selected === index && canDiscard) {
                    discard.click();
                    return;
                }
                if (selected !== null) hand.children[selected].setAttribute('aria-pressed', 'false');
                selected = index;
                button.setAttribute('aria-pressed', 'true');
                hint.textContent = name(tile);
                if (discard) discard.disabled = false;
            };
        });
    }

    window.mini = {
        id: 'mahjong', title: 'Mahjong', min: 4, max: 4,
        help: 'Make four sets and a pair, or seven different pairs. A set is three identical tiles or three consecutive ranks in one suit. Winds and dragons cannot form runs.\n\nEast starts. You draw automatically. The gold dot marks your draw. Choose a tile and tap Discard, or tap the same tile twice. Declare a win when offered.\n\nA discard can complete a win, a triplet (pung), or a run (chow). Wins have priority in seat order, then pung, then chow for the next seat only. Claiming replaces your draw. Pass to decline.\n\nThis is a single hand with 136 tiles, no flowers, kongs, bonus scoring or minimum points. An empty wall ends in a draw after the final discard and win claims.',
        initial, view, act, bot, turn: s => s.active, result, render
    };
})();
