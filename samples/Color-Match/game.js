'use strict';
(() => {
    const colors = ['Lagoon', 'Coral', 'Honey', 'Iris'];
    const symbols = ['Orbit', 'Bloom', 'Bolt', 'Moon', 'Peak', 'Wave', 'Skip', 'Reverse', 'Draw two', 'Prism'];
    const art = [
        '<circle cx="32" cy="32" r="17"/><ellipse cx="32" cy="32" rx="30" ry="9" transform="rotate(-32 32 32)"/>',
        '<path d="M32 4C36 24 44 28 60 32C44 36 36 40 32 60C28 40 20 36 4 32C20 28 28 24 32 4Z" fill="currentColor"/>',
        '<path d="M37 5 11 37h18l-3 22 27-33H35Z" fill="currentColor"/>',
        '<path d="M32 7a25 25 0 1 0 25 30A21 21 0 0 1 32 7Z" fill="currentColor"/>',
        '<path d="M5 50 24 17l9 16 9-13 17 30ZM20 50l13-17"/>',
        '<path d="M6 21q13-15 26 0t26 0M6 34q13-15 26 0t26 0M6 47q13-15 26 0t26 0"/>',
        '<circle cx="32" cy="32" r="24"/><path d="M15 49 49 15"/>',
        '<path d="M8 27h45L40 14M56 37H11l13 13"/>',
        '<path d="M7 32h16m-8-8v16m17-16q0-9 10-9 11 0 11 9c0 11-20 16-20 25h22"/>',
        '<path d="m32 5 26 27-26 27L6 32Z M32 5v54M6 32h52"/>'
    ];
    const icon = symbol => '<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="4.5">' + art[symbol] + '</svg>';
    const top = s => s.pile[s.pile.length - 1];
    function shuffle(a) {
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }
    function initial(n) {
        const deck = [];
        for (let color = 0; color < 4; color++) {
            for (let symbol = 0; symbol < 9; symbol++) {
                deck.push({ color, symbol });
                if (symbol < 6) deck.push({ color, symbol });
            }
            deck.push({ color: -1, symbol: 9 });
        }
        shuffle(deck);
        const [first] = deck.splice(deck.findIndex(c => c.symbol < 6), 1);
        return { deck, pile: [first], color: first.color, hands: Array.from({length:n}, () => deck.splice(0, 5)),
            turn: 0, step: 1, winner: null, passes: 0, note: 'Match the color or symbol' };
    }
    function draw(s, seat) {
        if (!s.deck.length && s.pile.length > 1) s.deck = shuffle(s.pile.splice(0, s.pile.length - 1));
        if (!s.deck.length) return false;
        s.hands[seat].push(s.deck.pop());
        return true;
    }
    const fits = (card, color, last) => card.symbol === 9 || card.color === color || card.symbol === last.symbol;
    function act(s, seat, a) {
        if (seat !== s.turn || s.winner !== null || !a) return false;
        const n = s.hands.length, hand = s.hands[seat];
        const next = i => (i + s.step + n) % n;
        if (a.type === 'draw') {
            if (draw(s, seat)) { s.passes = 0; s.note = 'Drew one card'; }
            else {
                if (hand.some(c => fits(c, s.color, top(s)))) return false;
                s.note = 'No cards to draw';
                if (++s.passes === n) s.winner = -1;
            }
            s.turn = next(seat);
            return true;
        }
        if (a.type !== 'play' || !Number.isInteger(a.index)) return false;
        const card = hand[a.index];
        if (!card || !fits(card, s.color, top(s))) return false;
        if (card.symbol === 9 && ![0,1,2,3].includes(a.color)) return false;
        s.pile.push(hand.splice(a.index, 1)[0]);
        s.passes = 0;
        s.color = card.symbol === 9 ? a.color : card.color;
        s.note = symbols[card.symbol] + ' · ' + colors[s.color];
        if (!hand.length) { s.winner = seat; return true; }
        if (card.symbol === 7) s.step *= -1;
        s.turn = next(seat);
        if (card.symbol === 8) { draw(s, s.turn); draw(s, s.turn); }
        if (card.symbol === 6 || card.symbol === 8 || (card.symbol === 7 && n === 2)) s.turn = next(s.turn);
        return true;
    }
    function bot(s, seat) {
        const hand = s.hands[seat];
        if (s.turn !== seat || s.winner !== null) return null;
        const counts = colors.map((_, i) => hand.filter(c => c.color === i).length);
        let best = -1, index = -1;
        hand.forEach((card, i) => {
            if (!fits(card, s.color, top(s))) return;
            const score = card.symbol === 9 ? 0 : counts[card.color] + (card.symbol >= 6 ? 3 : 0);
            if (score > best) { best = score; index = i; }
        });
        return index < 0 ? {type:'draw'} : {type:'play', index, color:counts.indexOf(Math.max(...counts))};
    }
    const view = (s, i) => ({ hand:s.hands[i], counts:s.hands.map(h => h.length), turn:s.turn, last:top(s),
        color:s.color, left:s.deck.length + s.pile.length - 1, step:s.step, winner:s.winner, note:s.note });
    const result = s => s.winner === null ? null : s.winner < 0 ? 'Draw · No moves left' : 'Seat ' + (s.winner + 1) + ' cleared their hand!';
    const title = card => (card.color < 0 ? '' : colors[card.color] + ' ') + symbols[card.symbol];
    function face(card) {
        const el = document.createElement('span');
        el.className = 'cm-card cm-' + (card.color < 0 ? 'wild' : card.color);
        el.innerHTML = icon(card.symbol) + '<b>' + symbols[card.symbol] + '</b>';
        return el;
    }
    function render(root, v, ctx) {
        const mine = v.turn === ctx.me && v.winner === null;
        root.innerHTML = `<div class="cm-table">
            <div class="cm-seats"></div>
            <div class="cm-field">
                <button id="cm-draw" aria-label="Draw a card"><span>✦</span><b>Draw</b></button>
                <div class="cm-show"></div>
            </div>
            <div class="cm-note"></div>
            <div class="cm-palette" hidden></div>
            <div class="cm-caption"><strong></strong><span></span></div>
            <div class="cm-hand"></div>
        </div>`;
        const $ = q => root.querySelector(q);
        ctx.names.forEach((name, seat) => {
            const tag = document.createElement('span');
            tag.className = seat === v.turn ? 'cm-active' : '';
            tag.textContent = (seat + 1) + ' · ' + name + '  ';
            const count = document.createElement('b');
            count.textContent = v.counts[seat];
            tag.append(count);
            $('.cm-seats').append(tag);
        });
        $('.cm-show').append(face(v.last));
        $('.cm-note').textContent = v.note + (v.step > 0 ? '  ↻' : '  ↺');
        const draw = $('#cm-draw');
        draw.disabled = !mine || (!v.left && v.hand.some(c => fits(c, v.color, v.last)));
        draw.querySelector('b').textContent = v.left ? 'Draw' : 'Pass';
        draw.onclick = () => ctx.send({ type: 'draw' });
        $('.cm-caption strong').textContent = v.winner !== null ? 'Final hand' : mine ? 'Your turn' : ctx.names[v.turn] + ' to play';
        $('.cm-caption span').textContent = v.hand.length + (v.hand.length === 1 ? ' card' : ' cards');
        const palette = $('.cm-palette');
        v.hand.forEach((card, index) => {
            const button = document.createElement('button');
            button.className = 'cm-play';
            button.dataset.index = index;
            button.setAttribute('aria-label', title(card));
            button.disabled = !mine || !fits(card, v.color, v.last);
            if (mine && button.disabled) button.classList.add('cm-dim');
            button.append(face(card));
            button.onclick = () => {
                if (card.symbol !== 9) return ctx.send({type:'play', index});
                palette.replaceChildren();
                palette.hidden = false;
                colors.forEach((name,color) => {
                    const choice = document.createElement('button');
                    choice.className = 'cm-' + color;
                    choice.textContent = name;
                    choice.onclick = () => ctx.send({ type:'play', index, color });
                    palette.append(choice);
                });
                palette.querySelector('button').focus();
            };
            $('.cm-hand').append(button);
        });
    }
    window.mini = {
        id:'color', title:'Color Match Cards', min:2, max:8, initial, act, view, turn:s => s.turn, bot, botDelay:950, result, render,
        help:'Empty your hand first. Play a lit card that matches the color or symbol, or draw one to end your turn. The rim color and corner marks identify the four suits.\n\nSkip passes over the next seat. Reverse changes direction, acting as a skip with two players. Draw two makes the next player take two cards and miss their turn. Prism lets you choose the new color.'
    };
})();
