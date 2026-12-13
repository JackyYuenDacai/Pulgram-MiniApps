'use strict';

// Pulgram's bridge carries JSON inside a ChatMessage. Keep the original event names
// and board layouts so a peer using an earlier Chess or Gomoku ZIP can still play.
function createMatch(sdk, game, ui) {
    let id = null, peer = null, invitation = null, retryTimer, recovering = false;
    const opposite = side => game.sides.find(value => value !== side);
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
    const me = sdk.getUserId();
    const match = {
        active: false, waiting: false, side: null,
        invite() {
            if (match.waiting) return;
            invitation = uid();
            match.waiting = true;
            ui.render();
            retryTimer = setTimeout(() => {
                match.waiting = false;
                ui.render();
            }, 12000);
            send(match.active ? 'rematch_request' : 'invitation', { nextId: invitation });
        },
        moved(move) {
            send('move', { move, ply: ui.read().ply });
            sync();
        },
        request() {
            recovering = true;
            send('sync_request');
        },
        leave() {
            clearTimeout(retryTimer);
            id = peer = invitation = match.side = null;
            match.active = match.waiting = recovering = false;
        }
    };

    function send(event, fields = {}) {
        try {
            sdk.sendMessage(JSON.stringify({
                type: game.id + '_' + event, gameId: id, toUser: peer, ...fields
            }));
        } catch {
            ui.notice('Could not reach Pulgram. Reopen the chat to reconnect.');
        }
    }

    function sync() {
        const { state, ply, lastMove } = ui.read();
        send('sync', { state, ply, lastMove, timestamp: Date.now(), playerColor: opposite(match.side) });
    }

    function start(sender, side, gameId, state = game.initial(), ply = 0, lastMove = null) {
        match.leave();
        peer = sender;
        id = gameId;
        match.side = side;
        match.active = true;
        ui.update(state, lastMove, ply);
    }

    function receive(message) {
        if (!ui.online() || !message?.senderId || message.senderId === me ||
            (message.type && message.type !== 'APP_DATA') ||
            (peer && message.senderId !== peer)) return;
        let data;
        try { data = JSON.parse(message.content); } catch { return; }
        if (typeof data?.type !== 'string' || !data.type.startsWith(game.id + '_') ||
            (data.toUser && data.toUser !== me)) return;
        const event = data.type.slice(game.id.length + 1);
        const sender = message.senderId;
        const { state, ply, result } = ui.read();

        if (event === 'invitation' || event === 'rematch_request') {
            const again = event === 'rematch_request';
            if (again !== match.active || (again && !result)) return;
            if (again && data.gameId && id && data.gameId !== id) return;
            // Simultaneous invites must agree on a single host.
            if (invitation && data.nextId && invitation < data.nextId) return;
            start(sender, again ? opposite(match.side) : game.sides[1], data.nextId || null);
            send(again ? 'rematch_accept' : 'accept', { nextId: id });
            return;
        }
        if (event === 'accept' || event === 'rematch_accept') {
            const again = event === 'rematch_accept';
            if (!invitation || (data.nextId && data.nextId !== invitation) || again !== match.active) return;
            start(sender, again ? opposite(match.side) : game.sides[0], invitation);
            sync();
            return;
        }
        if (id && data.gameId && data.gameId !== id) return;
        if (event === 'sync_request' && match.active) sync();
        if (event === 'move' && match.active && !result && state.currentTurn !== match.side &&
            (data.ply == null || data.ply === ply + 1)) {
            const next = game.play(state, data.move);
            if (next) ui.update(next, data.move, ply + 1);
        }
        if (event !== 'sync' || !game.sides.includes(data.playerColor) || !game.validState(data.state)) return;
        if (!match.active) {
            if (!recovering || invitation) return;
            const count = data.ply ?? (data.state.currentTurn === game.sides[0] ? 0 : 1);
            if (!Number.isSafeInteger(count) || count < 0 || game.sides[count % 2] !== data.state.currentTurn) return;
            start(sender, data.playerColor, data.gameId || null, data.state, count);
            return;
        }
        if (data.playerColor !== match.side) return;
        if (!id && data.gameId) id = data.gameId;
        // An active game never replaces its board from a snapshot. Recover a
        // dropped move only by replaying it through the same rules as a tap.
        if (!result && data.ply === ply + 1 && state.currentTurn !== match.side && data.lastMove) {
            const next = game.play(state, data.lastMove);
            if (next) ui.update(next, data.lastMove, data.ply);
        }
    }

    sdk.setOnMessageReceivedListener(receive);
    document.addEventListener('visibilitychange', () => {
        if (!ui.online()) return;
        if (!document.hidden) match.request();
        else if (match.active) sync();
    });
    return match;
}
