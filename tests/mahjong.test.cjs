const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');

const packaged = path.join(__dirname, '../samples/Mahjong/game.js');
const api = { window: {}, Math: Object.create(Math) };
let seed = 632;
api.Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
vm.runInNewContext(fs.readFileSync(packaged, 'utf8'), api);
const game = api.window.mini;
const discard = tile => ({ type: 'discard', tile });
const pass = { type: 'pass' };
const win = { type: 'win' };

function conservation(s) {
    const tiles = [...s.wall, ...s.hands.flat(), ...s.open.flat(2), ...s.river.map(r => r.tile)];
    assert.equal(tiles.length, 136);
    const histogram = Array(34).fill(0);
    for (const t of tiles) histogram[t]++;
    assert.ok(histogram.every(count => count === 4));
}

function fixture() {
    const s = game.initial(4);
    s.hands = [[], [], [], []];
    return s;
}

test('the host deals all four seats and reveals only the viewer’s private tiles', () => {
    const s = game.initial(4);
    conservation(s);
    assert.deepEqual(Array.from(s.hands, h => h.length), [14, 13, 13, 13]);
    assert.equal(s.wall.length, 83);
    assert.equal(game.turn(s), 0);
    const first = game.view(s, 0);
    assert.equal(first.hand.at(-1), s.drawn);
    const second = game.view(s, 1);
    assert.equal(second.drawn, null);
    assert.equal(second.hand.length, 13);
    assert.ok(!('wall' in second || 'hands' in second || 'claims' in second));
    second.hand.pop();
    assert.equal(s.hands[1].length, 13);
});

test('invalid, off-turn, and out-of-phase actions leave the state untouched', () => {
    const s = game.initial(4);
    const initial = JSON.stringify(s);
    for (const action of [null, pass, { type: 'chow', start: 3 }, discard(-1), discard('3'), discard(34)]) {
        assert.equal(game.act(s, 0, action), false);
    }
    assert.equal(game.act(s, 2, discard(s.hands[2][0])), false);
    assert.equal(JSON.stringify(s), initial);
});

test('a discard win has priority over pung and chow, with clockwise tie breaking', () => {
    const s = fixture();
    s.hands[0] = [2];
    s.hands[1] = [0,1,3,4,5,9,10,11,22,23,24,27,27];
    s.hands[2] = [2,2];
    s.hands[3] = [3,4,6,7,8,12,13,14,18,19,20,29,29];
    assert.ok(game.act(s, 0, discard(2)));
    assert.equal(game.turn(s), 1);
    assert.equal(game.view(s, 1).choices[0].type, 'win');
    assert.equal(game.view(s, 3).choices.length, 0);
    assert.ok(!game.act(s, 2, { type: 'pung' }));
    assert.ok(game.act(s, 1, pass));
    assert.equal(game.turn(s), 3);
    assert.ok(game.act(s, 3, win));
    assert.equal(game.turn(s), null);
    assert.equal(s.hands[3].length, 14);
    assert.equal(s.river.length, 0);
    assert.match(game.result(s), /North wins.*Discard/);
    assert.ok(!game.act(s, 3, discard(2)));
});

test('pung precedes next-seat chow and claiming replaces the draw', () => {
    const s = fixture();
    s.hands[0] = [4];
    s.hands[1] = [2,3,5,6,13];
    s.hands[2] = [4,4,9];
    assert.ok(game.act(s, 0, discard(4)));
    assert.equal(game.turn(s), 2);
    const pungState = JSON.parse(JSON.stringify(s));
    assert.ok(game.act(pungState, 2, { type: 'pung' }));
    assert.equal(pungState.wall.length, 83);
    assert.deepEqual(Array.from(pungState.open[2][0]), [4,4,4]);
    assert.deepEqual(pungState.hands[2], [9]);
    assert.ok(game.act(s, 2, pass));
    assert.equal(game.turn(s), 1);
    assert.deepEqual(Array.from(game.view(s, 1).choices, c => c.start), [2,3,4]);
    assert.ok(!game.act(s, 1, { type: 'chow', start: 1 }));
    assert.ok(game.act(s, 1, { type: 'chow', start: 3 }));
    assert.deepEqual(Array.from(s.open[1][0]), [3,4,5]);
    assert.deepEqual(s.hands[1], [2,6,13]);
    assert.equal(s.river.length, 0);
    assert.equal(s.wall.length, 83);
    assert.ok(game.act(s, 1, discard(13)));
    assert.equal(game.turn(s), 2);
    assert.equal(s.wall.length, 82);
});

test('runs cannot cross suits or include honors, and passing allows the next draw', () => {
    for (const tile of [8, 26, 27]) {
        const s = fixture();
        s.hands[0] = [tile];
        s.hands[1] = [tile + 1, tile + 2];
        s.hands[2] = [tile - 1, tile - 2];
        assert.ok(game.act(s, 0, discard(tile)));
        assert.equal(game.turn(s), 1);
        assert.equal(s.phase, 'discard');
        assert.equal(s.wall.length, 82);
    }
});

test('drawn wins support regular hands, exposed sets and seven distinct pairs', () => {
    for (const [exposed, hand] of [
        [[], [0,1,2,3,4,5,9,10,11,27,27,27,30,30]],
        [[[9,10,11]], [0,1,2,3,4,5,27,27,27,30,30]],
        [[], [0,0,2,2,4,4,10,10,17,17,19,19,33,33]]
    ]) {
        const s = fixture();
        s.open[0] = exposed;
        s.hands[0] = hand;
        s.drawn = hand[0];
        assert.ok(game.view(s, 0).canWin);
        assert.ok(game.act(s, 0, game.bot(s, 0)));
        assert.match(game.result(s), /East wins.*Self-draw/);
    }
    const bad = fixture();
    bad.hands[0] = [0,0,0,0,2,2,4,4,10,10,17,17,19,19];
    assert.ok(!game.act(bad, 0, win));
});

test('an empty wall permits a final win, then a draw if declined', () => {
    const s = fixture();
    s.hands[0] = [2];
    s.hands[1] = [0,1,3,4,5,9,10,11,22,23,24,27,27];
    s.wall = [];
    assert.ok(game.act(s, 0, discard(2)));
    assert.equal(game.view(s, 1).choices[0].type, 'win');
    assert.ok(game.act(s, 1, pass));
    assert.match(game.result(s), /Draw/);
    assert.equal(game.turn(s), null);
});

test('automated rounds terminate with 136 conserved tiles after every action', () => {
    for (let round = 0; round < 20; round++) {
        const s = game.initial(4);
        let steps = 0;
        while (!game.result(s)) {
            const seat = game.turn(s);
            assert.ok(++steps < 500);
            assert.ok(game.act(s, seat, game.bot(s, seat)));
            conservation(s);
        }
    }
});
