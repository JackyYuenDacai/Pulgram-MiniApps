'use strict';

// Each game owns the rules and rendering. The shell owns the devices, turns and controls.
function openBoard(game) {
    const paths = {
        help: 'M9 9a3 3 0 1 1 4 2.83c-.9.3-1 1-1 2.17M12 18h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
        local: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3a4 4 0 0 1 0 8M17 14q5 1 5 7',
        cpu: 'M12 3v4M8 3h8M6 7h12q3 0 3 3v8q0 3-3 3H6q-3 0-3-3v-8q0-3 3-3M8 13v2m8-2v2M1 12v4m22-4v4',
        chat: 'M5 18H3V4h18v14H11l-6 4zM7 10h10M7 14h5',
        undo: 'M9 4 3 10l6 6M4 10h10a7 7 0 0 1 7 7v3',
        reset: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
        music: 'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 9l12-2',
        sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14'
    };
    const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>';
    const tool = (id, label, image = id) => '<button class="control" id="' + id + '" title="' + label + '" aria-label="' + label + '">' + icon(image) + '</button>';
    const $ = id => document.getElementById(id);
    // Only the bundled game descriptions and icons are used as markup.
    document.querySelector('main').innerHTML = `
        <div class="panel">
            <header>
                <div>
                    <div class="eyebrow"><svg viewBox="0 0 30 18" aria-hidden="true"><path d="M1 10H8L12 2L18 16L22 8H29" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8"/></svg>Pulgram</div>
                    <h1>${game.title}</h1>
                </div>
                <div class="tools">
                    ${$('music') ? tool('musicToggle', 'Music', 'music') + tool('soundToggle', 'Move sound', 'sound') : ''}
                    ${tool('help', 'How to play')}
                </div>
            </header>
            <p class="summary">${game.summary}</p>
            <div class="modes" role="group" aria-label="Play mode">
                <button id="local">${icon('local')}Two players</button>
                <button id="cpu">${icon('cpu')}Computer</button>
                <button id="chat" hidden>${icon('chat')}Chat</button>
            </div>
            <div class="info" role="status" aria-live="polite">
                <div class="turn"><span class="token"></span><span id="status"></span></div>
                <span id="detail"></span>
            </div>
            <div class="actions">
                <button class="control" id="undo">${icon('undo')}Undo</button>
                <button class="control primary" id="startButton"></button>
            </div>
            <p id="notice" hidden role="alert"></p>
        </div>
        <div class="frame"><div id="board" role="group" aria-label="${game.title} board"></div></div>`;

    const board = $('board'), dialog = document.querySelector('dialog');
    const [first, second] = game.sides;
    const buttons = [];
    let mode = 'local', state = game.initial(), history = [], result = null;
    let pending, match, lastMove = null, ply = 0, noticeTimer;
    const online = () => mode === 'chat';
    const canPlay = () => !result && (online() ? match.active && match.side === state.currentTurn :
        mode === 'local' || state.currentTurn === first);

    function notice(text) {
        clearTimeout(noticeTimer);
        $('notice').textContent = text;
        $('notice').hidden = false;
        noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 3600);
    }

    function ask(title, text, options) {
        if (dialog.open) dialog.close();
        dialog.innerHTML = '<h2 id="prompt"></h2><p></p><div class="actions"></div>';
        $('prompt').textContent = title;
        dialog.querySelector('p').textContent = text;
        for (const [label, action] of options) {
            const button = document.createElement('button');
            button.className = 'control' + (action ? ' primary' : '');
            button.textContent = label;
            button.onclick = () => { dialog.close(); action?.(); };
            dialog.querySelector('.actions').append(button);
        }
        dialog.showModal();
    }

    $('help').onclick = () => ask('How to play', game.summary + '\n\n' + game.help, [['Got it', () => {}]]);
    board.style.setProperty('--size', game.size);
    for (let i = 0; i < game.size ** 2; i++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.tabIndex = i === game.focus ? 0 : -1;
        cell.onclick = () => {
            if (canPlay()) game.choose(state, Number(cell.dataset.row), Number(cell.dataset.col), play, render, ask);
        };
        cell.onfocus = () => buttons.forEach(b => { b.tabIndex = b === cell ? 0 : -1; });
        cell.onkeydown = e => {
            const directions = { ArrowUp: -game.size, ArrowDown: game.size, ArrowRight: 1, ArrowLeft: -1 };
            if (!Object.prototype.hasOwnProperty.call(directions, e.key)) return;
            e.preventDefault();
            const next = i + directions[e.key];
            if (Math.abs(directions[e.key]) === 1 && Math.floor(next / game.size) !== Math.floor(i / game.size)) return;
            buttons[next]?.focus();
        };
        buttons.push(cell);
        board.append(cell);
    }

    game.setup?.(board);

    function render() {
        const turn = state.currentTurn, waiting = online() && !match.active;
        const side = result?.winner || turn;
        const flip = online() && match.side === second && game.flip;
        document.body.classList.toggle('finished', !!result);
        document.querySelector('.token').dataset.side = game.names[side].toLowerCase();
        document.querySelector('.token').hidden = waiting || (!!result && !result.winner);
        let status = game.names[turn] + ' to move';
        if (online()) status = waiting ? (match.waiting ? 'Invite sent' : 'Play in chat') :
            (turn === match.side ? 'Your turn' : 'Their turn');
        if (mode === 'cpu') status = turn === first ? 'Your turn' : 'Thinking…';
        $('status').textContent = result?.label || (status + (game.check?.(state) ? ' · Check' : ''));
        $('detail').textContent = waiting ? '' : online() ? 'You · ' + game.names[match.side] :
            (lastMove ? game.describe(lastMove, ply) : game.firstHint);
        board.setAttribute('aria-disabled', String(!canPlay()));
        const context = { lastMove, result, flip, allowed: canPlay() };
        buttons.forEach((cell, i) => {
            const index = flip ? buttons.length - i - 1 : i;
            const row = Math.floor(index / game.size), col = index % game.size;
            cell.dataset.row = row;
            cell.dataset.col = col;
            game.paint(cell, state, row, col, context);
        });
        for (const button of document.querySelectorAll('.modes button')) {
            button.setAttribute('aria-pressed', String(mode === button.id));
        }
        $('undo').hidden = online();
        $('undo').disabled = !history.length;
        const action = $('startButton');
        action.parentElement.hidden = online() && !waiting && !result;
        action.disabled = online() && match.waiting;
        const label = online() && match.waiting ? 'Waiting…' : waiting ? 'Invite player' : result ? 'Rematch' : 'New game';
        action.innerHTML = icon(waiting ? 'chat' : 'reset') + label;
    }

    function update(next, move = null, number = 0) {
        clearTimeout(pending);
        game.clear?.();
        state = next;
        lastMove = move;
        ply = number;
        result = game.end(state);
        render();
        if (move && number > 0 && $('soundToggle')?.getAttribute('aria-pressed') === 'true') {
            $('sound').currentTime = 0;
            $('sound').play().catch(error => {
                if (error.name !== 'AbortError') notice('Move sound unavailable');
            });
        }
        if (!result && mode === 'cpu' && state.currentTurn === second) {
            pending = setTimeout(() => play(game.computer(state)), 380);
        }
    }

    function play(move) {
        if (!move || result) return;
        const next = game.play(state, move);
        if (!next) return;
        if (!online()) history.push({ state, lastMove, ply });
        update(next, move, ply + 1);
        if (online()) match.moved(move);
    }

    function reset(nextMode) {
        match?.leave();
        mode = nextMode;
        history = [];
        update(game.initial());
        if (online()) match.request();
    }
    function confirmReset(nextMode) {
        if ((!ply && !(online() && match.active)) || result) return reset(nextMode);
        ask('Start over?', 'This ends the current game on this device.', [['Keep playing'], ['Start over', () => reset(nextMode)]]);
    }
    for (const button of document.querySelectorAll('.modes button')) {
        button.onclick = () => { if (button.id !== mode) confirmReset(button.id); };
    }
    $('startButton').onclick = () => online() ? match.invite() : confirmReset(mode);
    $('undo').onclick = () => {
        let snapshot = history.pop();
        if (mode === 'cpu' && snapshot.state.currentTurn === second) snapshot = history.pop();
        update(snapshot.state, snapshot.lastMove, snapshot.ply);
    };

    if ($('music')) {
        for (const id of ['music', 'sound']) {
            const control = $(id + 'Toggle');
            control.setAttribute('aria-pressed', 'false');
            control.onclick = async () => {
                const enable = control.getAttribute('aria-pressed') === 'false';
                control.setAttribute('aria-pressed', String(enable));
                if (id !== 'music') return;
                if (!enable) return $('music').pause();
                try { await $('music').play(); }
                catch (error) {
                    if (error.name !== 'AbortError') {
                        control.setAttribute('aria-pressed', 'false');
                        notice('Music unavailable');
                    }
                }
            };
        }
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                $('music').pause();
                $('musicToggle').setAttribute('aria-pressed', 'false');
            }
        });
    }

    function connect() {
        if (window.AndroidBridge) document.body.classList.add('native');
        if (match || !window.pulgram || !window.AndroidBridge || pulgram.isStandaloneMode()) return;
        match = createMatch(pulgram, game, {
            online, update, render, notice,
            read: () => ({ state, ply, lastMove, result })
        });
        $('chat').hidden = false;
        if (mode === 'local' && !ply) reset('chat');
    }
    render();
    document.addEventListener('pulgramready', connect);
    connect();
}
