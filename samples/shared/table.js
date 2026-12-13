'use strict';

(() => {
    const game = window.mini;
    const $ = id => document.getElementById(id);
    const root = $('game'), dialog = $('dialog');
    const settings = $('seats');
    let lastRound, toastTimer;
    let sdk;
    if (window.AndroidBridge) {
        document.body.classList.add('native');
        try { if (!pulgram.isStandaloneMode() && pulgram.getUserId()) sdk = pulgram; } catch { /* offline */ }
    }
    const room = new PulgramRoom(game, sdk, render, toast);
    const host = () => room.host === room.id;
    let count = Number(document.body.dataset.players);
    for (let n = game.min; n <= game.max; n++) {
        settings.add(new Option(String(n), String(n), n === count, n === count));
    }
    settings.onchange = () => { count = Number(settings.value); };
    $('name').value = 'Player ' + (Math.floor(Math.random() * 90) + 10);
    $('title').textContent = game.title;
    $('about').textContent = game.help;
    $('seatLabel').hidden = game.max === game.min;
    $('host').onclick = () => room.create($('name').value);
    $('practice').onclick = practice;
    $('invite').onclick = () => { room.offer(); toast('Invitation sent in this chat'); };
    $('discover').onclick = () => { room.discover(); render(); toast('Looking for open tables…'); };
    $('start').onclick = () => room.start(Math.max(room.members.length, count));
    $('cancel').onclick = leave;
    $('info').onclick = () => prompt('How to play', 'help');
    $('manage').onclick = () => prompt('Game options', 'options');
    $('dismiss').onclick = () => dialog.close();
    $('quit').onclick = leave;
    $('restart').onclick = () => {
        dialog.close();
        if (room.local) practice();
        else room.start(count);
    };
    $('syncLobby').onclick = $('refresh').onclick = () => {
        room.send('sync', {}, room.host);
        dialog.close();
        toast('Sync requested');
    };
    $('replay').onclick = () => room.local ? practice() : room.start(count);
    $('back').onclick = leave;

    function toast(message) {
        $('toast').textContent = message;
        $('toast').hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3300);
    }

    function practice() {
        room.create('You', true);
        room.start(count);
    }

    function leave() {
        dialog.close();
        room.leave();
        if (sdk) room.discover();
    }

    function prompt(title, tab) {
        $('prompt').textContent = title;
        $('about').hidden = tab !== 'help';
        $('actions').hidden = tab !== 'options';
        $('refresh').hidden = host();
        $('restart').hidden = !host() || (!room.local && room.members.filter(m => m.id).length < 2);
        $('quit').hidden = !sdk;
        $('quit').textContent = host() && !room.local ? 'Close room' : 'Back to lobby';
        $('setSize').append($('seatLabel'));
        $('seatLabel').hidden = game.min === game.max || !host();
        dialog.showModal();
    }

    function render() {
        const playing = room.phase === 'playing';
        if (lastRound !== room.round) {
            game.cleanup?.();
            root.replaceChildren();
            lastRound = room.round;
            if (dialog.open) dialog.close();
        }
        $('manage').hidden = !playing;
        $('lobby').hidden = playing;
        root.hidden = !playing;
        $('outcome').hidden = !playing || !room.outcome;
        $('mode').textContent = room.local ? 'Practice' : 'Chat';
        if (!playing) {
            const browsing = room.phase === 'idle';
            $('browse').hidden = !browsing;
            $('waiting').hidden = browsing;
            $('lobbySize').append($('seatLabel'));
            $('seatLabel').hidden = game.min === game.max || (!browsing && !host());
            const list = $('rooms');
            list.replaceChildren();
            room.offers.forEach((offer, key) => {
                const join = document.createElement('button');
                join.className = 'table-button primary';
                join.textContent = (offer.running ? 'Rejoin ' : 'Join ') + offer.name + ' · ' + offer.count + ' players';
                join.onclick = () => room.join(key, $('name').value);
                list.append(join);
            });
            $('waitingText').textContent = room.phase === 'joining' ? 'Joining…' : host() ?
                'Start with at least one friend. Computers fill open seats.' : 'Waiting for the host to start';
            $('roster').textContent = (host() ? room.members.map(m => m.name) : room.names).join('  •  ');
            $('hostTools').hidden = !host();
            $('syncLobby').hidden = host() || room.phase !== 'waiting';
            $('start').disabled = room.members.length < 2;
            for (const option of settings.options) option.disabled = host() && Number(option.value) < room.members.length;
            if (host() && count < room.members.length) settings.value = String(count = room.members.length);
            return;
        }
        $('again').textContent = room.outcome || '';
        $('replay').hidden = !host() || (!room.local && room.members.filter(m => m.id).length < 2);
        $('back').hidden = !sdk;
        const round = room.round;
        game.render(root, room.data, {
            me: room.me, names: room.names.slice(), local: room.local, round,
            send: action => { if (room.round === round) return room.play(action); }
        });
    }

    // Keep an absent guest's seat while they reopen the game. An explicit exit
    // gives that seat to a computer, so a turn-based game does not stall.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden || room.local) return;
        if (!room.room) room.discover();
        else if (!host()) room.send('sync', {}, room.host);
    });
    if (sdk) {
        // The Android receiver is attached in onPageFinished. An earlier reply can be missed.
        document.addEventListener('pulgramready', () => {
            if (room.phase === 'idle') room.send('find');
        }, { once: true });
        render();
        room.discover();
    } else practice();
})();
