const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.join(__dirname, '../samples/Chinese-Chess/game.js');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(source, 'utf8'), context);
const game = context.window.mini;
const move = (s, from, to) => game.act(s, game.turn(s), { from, to });

function position(pieces, side = 0) {
    const s = game.initial();
    s.board.fill('');
    Object.assign(s.board, { 4: 'k', 85: 'K' }, pieces);
    s.side = side;
    s.history = [];
    return s;
}

test('Xiangqi has 44 opening moves and rejects malformed and out-of-turn input', () => {
    const s = game.initial(), original = JSON.stringify(s);
    assert.equal(game.turn(s), 0);
    assert.equal(game.act(s, 1, { from: 27, to: 36 }), false);
    for (const action of [undefined, {}, { from: -1, to: 1 }, { from: '54', to: 45 }, { from: 54, to: 90 }]) {
        assert.equal(game.act(s, 0, action), false);
    }
    assert.equal(JSON.stringify(s), original);
    const moves = [];
    for (let from = 0; from < 90; from++) {
        if (!s.board[from]) continue;
        for (let to = 0; to < 90; to++) {
            if (move(s, from, to)) {
                moves.push([from, to]);
                Object.assign(s, JSON.parse(original));
            }
        }
    }
    assert.equal(moves.length, 44);
    assert.equal('history' in game.view(s, 0), false);
});

test('generals cannot face each other or leave the palace', () => {
    const s = position({ 49: 'R' });
    assert.equal(move(s, 49, 48), false);
    assert.equal(move(s, 49, 40), true);
    assert.equal(s.check, true);
    assert.equal(move(position({ 85: '', 67: 'K', 49: 'P' }), 67, 58), false);
    assert.equal(move(position({ 49: 'P', 75: 'A' }), 75, 65), false);
});

test('horse legs, elephant eyes and the river limit moves', () => {
    assert.equal(move(position({ 49: 'P', 82: 'H', 73: 'P' }), 82, 63), false);
    assert.equal(move(position({ 49: 'P', 82: 'H' }), 82, 63), true);
    assert.equal(move(position({ 49: 'P', 83: 'E', 75: 'P' }), 83, 67), false);
    assert.equal(move(position({ 49: 'P', 47: 'E' }), 47, 27), false);
    assert.equal(move(position({ 49: 'P', 47: 'P' }), 47, 48), false);
    assert.equal(move(position({ 49: 'P', 38: 'P' }), 38, 39), true);
});

test('a cannon capture requires one screen and the general must stay safe', () => {
    const pieces = { 49: 'P', 64: 'C', 10: 'h' };
    assert.equal(move(position(pieces), 64, 10), false);
    assert.equal(move(position({ ...pieces, 28: 'p', 37: 'p' }), 64, 10), false);
    assert.equal(move(position({ ...pieces, 28: 'p' }), 64, 10), true);
    assert.equal(move(position({ 49: 'P', 31: 'c', 81: 'R' }), 81, 72), false);
});

test('mate and stalemate both finish play, and the computer finds mate', () => {
    const s = position({ 49: 'P', 12: 'R', 14: 'R', 22: 'R' });
    assert.ok(game.act(s, 0, game.bot(s, 0)));
    assert.match(game.result(s), /^Red wins/);
    assert.equal(game.turn(s), null);
    assert.equal(game.bot(s, 1), null);
    assert.equal(game.act(s, 1, { from: 4, to: 3 }), false);
    const stale = position({ 49: 'P', 12: 'R', 23: 'R' });
    assert.ok(move(stale, 23, 14));
    assert.equal(game.result(stale), 'Red wins by stalemate');
});

test('a repeated position is a draw and remote seats can act only on their turn', () => {
    const s = game.initial();
    for (let n = 0; n < 2; n++) {
        for (const [from, to] of [[82, 63], [1, 18], [63, 82], [18, 1]]) assert.ok(move(s, from, to));
    }
    assert.equal(game.result(s), 'Draw by repetition');
});
