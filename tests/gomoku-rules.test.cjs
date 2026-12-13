const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rules = path.join(__dirname, '../samples/Gomoku/rules.js');
const source = fs.readFileSync(rules, 'utf8');
const game = vm.runInNewContext(source + '\nGomokuRules');

function playAll(...moves) {
    let state = game.initial();
    for (const [row, col] of moves) {
        state = game.play(state, { row, col, color: state.currentTurn });
        assert.ok(state);
    }
    return state;
}

test('play enforces bounds, turn and occupancy without changing the previous board', () => {
    const start = game.initial();
    const valid = { row: 7, col: 7, color: 'black' };
    const next = game.play(start, valid);
    assert.equal(next.currentTurn, 'white');
    assert.equal(start.board[7][7], null);
    for (const move of [null, { ...valid, color: 'white' }, { ...valid, row: 0.5 },
        { ...valid, col: 15 }, { ...valid, row: -1 }, { ...valid, col: '7' }]) {
        assert.equal(game.play(start, move), null);
    }
    assert.equal(game.play(next, { ...valid, color: 'white' }), null);
});

test('five in any direction wins, including at edges, and ends the game', () => {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const points = [0, 1, 2, 3, 4].map(i => [i * dr, (dc < 0 ? 14 : 0) + i * dc]);
        const moves = points.flatMap((p, i) => i === 4 ? [p] : [p, [14, i]]);
        const state = playAll(...moves);
        assert.equal(state.winner, 'black');
        assert.equal(state.currentTurn, 'white');
        assert.deepEqual(Array.from(state.line, p => [p.row, p.col]), points);
        assert.ok(game.validState(state));
        assert.equal(game.computer(state), null);
        assert.equal(game.play(state, { row: 10, col: 0, color: 'white' }), null);
    }
});

test('a gap closed by white highlights all six stones', () => {
    const state = playAll([1, 0], [3, 0], [1, 2], [3, 1], [1, 4], [3, 2],
        [1, 6], [3, 4], [1, 8], [3, 5], [1, 10], [3, 3]);
    assert.equal(state.winner, 'white');
    assert.equal(state.currentTurn, 'black');
    assert.equal(state.line.length, 6);
    assert.ok(game.validState(state));
});

test('a full board without five is a draw', () => {
    const state = game.initial();
    for (let r = 0; r < 15; r++) {
        for (let c = 0; c < 15; c++) state.board[r][c] = (r * 2 + c) % 4 < 2 ? 'black' : 'white';
    }
    state.board[0][0] = null;
    const draw = game.play(state, { row: 0, col: 0, color: 'black' });
    assert.equal(draw.winner, 'draw');
    assert.ok(game.validState(draw));
    assert.equal(game.computer(draw), null);
});

test('sync accepts legacy snapshots and rejects forged wins, turns and highlights', () => {
    const win = playAll([0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3], [0, 4]);
    const { board, currentTurn, winner } = win;
    assert.ok(game.validState({ board, currentTurn, winner }));
    for (const state of [null, {}, { ...win, board: [] }, { ...win, currentTurn: 'black' },
        { ...win, winner: null }, { ...win, line: [] }, { ...win, line: Array(5).fill(win.line[0]) },
        { ...game.initial(), winner: 'draw' }]) assert.equal(game.validState(state), false);
    board[8][8] = 'blue';
    assert.equal(game.validState(win), false);
});

test('computer opens at center, extends open lines, blocks a gap and prioritizes its own win', () => {
    assert.deepEqual({ ...game.computer(game.initial()) }, { row: 7, col: 7, color: 'black' });
    const open = playAll([7, 6], [0, 0], [7, 7], [0, 1]);
    assert.deepEqual({ ...game.computer(open) }, { row: 7, col: 8, color: 'black' });
    const danger = playAll([5, 0], [1, 0], [5, 1], [2, 2], [5, 3], [3, 4], [5, 4]);
    assert.deepEqual({ ...game.computer(danger) }, { row: 5, col: 2, color: 'white' });
    const race = playAll([12, 0], [1, 0], [12, 1], [1, 1], [12, 2], [1, 2], [12, 3], [1, 3]);
    assert.equal(game.play(race, game.computer(race)).winner, 'black');
});
