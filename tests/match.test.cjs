const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => fs.readFileSync(path.join(__dirname, '../samples', file), 'utf8');
const game = {
    ...vm.runInNewContext(source('Gomoku/rules.js') + '\nGomokuRules'),
    id: 'gomoku', sides: ['black', 'white'],
    end: state => state.winner ? { winner: state.winner } : null
};
const matchSource = source('shared/match.js');

function session() {
    const queue = [], clients = {};
    function connect(id, peer) {
        const client = clients[id] = {};
        const sdk = {
            getUserId: () => id,
            setOnMessageReceivedListener(fn) { client.receive = fn; },
            sendMessage(content) { queue.push({ peer, message: { senderId: id, type: 'APP_DATA', content } }); }
        };
        const ui = {
            online: () => true, render() {}, notice() {},
            read: () => client.board,
            update(state, lastMove = null, ply = 0) {
                client.board = { state, lastMove, ply, result: game.end(state) };
            }
        };
        ui.update(game.initial());
        const createMatch = vm.runInNewContext(matchSource + '\ncreateMatch', {
            crypto: require('node:crypto').webcrypto,
            document: { addEventListener() {} }, setTimeout() {}, clearTimeout() {}
        });
        client.match = createMatch(sdk, game, ui);
        client.play = (row, col) => {
            const move = { row, col, color: client.match.side };
            const next = game.play(client.board.state, move);
            assert.ok(next, 'expected a legal local move');
            ui.update(next, move, client.board.ply + 1);
            client.match.moved(move);
        };
        return client;
    }
    // Deliver in order, including replies. Keep packets for replay and tampering tests.
    function flush() {
        const sent = [];
        while (queue.length) {
            assert.ok(sent.length < 30, 'unbounded peer response loop');
            const { peer, message } = queue.shift();
            sent.push(message);
            clients[peer].receive(message);
        }
        return sent;
    }
    const a = connect('alice', 'bob'), b = connect('bob', 'alice');
    flush();
    a.match.invite();
    assert.ok(a.match.waiting);
    flush();
    assert.ok(a.match.active && b.match.active);
    assert.deepEqual([a.match.side, b.match.side], ['black', 'white']);
    return { a, b, flush, queue, rejoin: () => connect('bob', 'alice') };
}

test('a third party cannot play for a peer, and replayed packets cannot rewind the board', () => {
    const { a, b, queue, flush } = session();
    a.play(7, 7);
    const first = queue.find(p => JSON.parse(p.message.content).type === 'gomoku_move').message;
    b.receive({ ...first, senderId: 'mallory' });
    assert.equal(b.board.ply, 0);
    flush();
    assert.equal(b.board.ply, 1);
    b.match.request();
    const snapshot = flush().find(m => JSON.parse(m.content).type === 'gomoku_sync');
    assert.ok(snapshot);
    b.play(8, 8);
    flush();
    b.receive(first);
    b.receive(snapshot);
    assert.equal(b.board.ply, 2);
    assert.equal(b.board.state.board[8][8], 'white');
    assert.deepEqual(Array.from(b.board.state.board.flat()), Array.from(a.board.state.board.flat()));
});

test('reopening the game recovers the correct seat, turn and position', () => {
    const { a, flush, rejoin } = session();
    a.play(5, 6);
    flush();
    const back = rejoin();
    back.match.request();
    flush();
    assert.ok(back.match.active);
    assert.equal(back.match.side, 'white');
    assert.equal(back.board.ply, 1);
    assert.equal(back.board.state.board[5][6], 'black');
    back.play(6, 6);
    flush();
    assert.equal(a.board.state.board[6][6], 'white');
});

test('both players see the win and trade seats on a fresh rematch', () => {
    const { a, b, flush } = session();
    for (let i = 0; i < 9; i++) {
        (i % 2 ? b : a).play(7 + i % 2, Math.floor(i / 2));
        flush();
    }
    for (const client of [a, b]) assert.equal(client.board.result.winner, 'black');
    a.match.invite();
    flush();
    assert.deepEqual([a.match.side, b.match.side], ['white', 'black']);
    for (const client of [a, b]) {
        assert.equal(client.board.ply, 0);
        assert.equal(client.board.result, null);
        assert.equal(client.board.state.board.flat().filter(Boolean).length, 0);
    }
    b.play(7, 7);
    flush();
    assert.equal(a.board.state.board[7][7], 'black');
});
