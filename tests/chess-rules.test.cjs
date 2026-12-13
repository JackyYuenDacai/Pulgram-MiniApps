const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rules = path.join(__dirname, '../samples/Chess/rules.js');
const source = fs.readFileSync(rules, 'utf8');
const chess = vm.runInNewContext(source + '\nChessRules');
const square = name => ({ row: 8 - Number(name[1]), col: 'abcdefgh'.indexOf(name[0]) });
const move = (s, notation, promotion) =>
    chess.play(s, square(notation.slice(0, 2)), square(notation.slice(2)), promotion);

function position(pieces, currentTurn = 'w', castling = '') {
    const board = Array.from({ length: 8 }, () => Array(8).fill(''));
    for (const [name, piece] of Object.entries(pieces)) {
        const { row, col } = square(name);
        board[row][col] = piece;
    }
    return { board, currentTurn, castling };
}

test('the starting board has 20 legal moves and 400 two-ply continuations', () => {
    function count(state, depth) {
        let total = 0;
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const destinations = chess.moves(state, row, col);
                if (depth === 1) total += destinations.length;
                else for (const to of destinations) total += count(chess.play(state, { row, col }, to), depth - 1);
            }
        }
        return total;
    }
    const state = chess.initial();
    assert.equal(count(state, 1), 20);
    assert.equal(count(state, 2), 400);
    assert.deepEqual(state, chess.initial());
    assert.equal(move(state, 'e7e5'), null);
    assert.equal(move(state, 'e2e5'), null);
    assert.equal(chess.play(state, null, square('e4')), null);
    assert.equal(chess.play(state, square('e2'), { row: 4, col: '4' }), null);
});

test('pins, king attacks and check prohibit illegal responses', () => {
    const pinned = position({ e1: 'wK', e2: 'wR', e8: 'bR', a8: 'bK' });
    assert.equal(move(pinned, 'e2d2'), null);
    assert.ok(move(pinned, 'e2e8'));
    assert.equal(move(position({ e1: 'wK', e3: 'bK', d1: 'wR' }), 'e1e2'), null);
    const check = position({ e1: 'wK', h1: 'wR', e8: 'bR', a8: 'bK' });
    assert.equal(chess.outcome(check), 'check');
    assert.equal(move(check, 'h1h2'), null);
    assert.ok(move(check, 'e1d1'));
});

test('castling moves both pieces, consumes rights and cannot cross an attacked square', () => {
    const start = position({ e1: 'wK', h1: 'wR', a1: 'wR', e8: 'bK', a8: 'bR' }, 'w', 'KQq');
    const white = move(start, 'e1g1');
    assert.equal(white.board[7][5], 'wR');
    assert.equal(white.board[7][7], '');
    assert.equal(white.castling, 'q');
    const black = move(white, 'e8c8');
    assert.equal(black.board[0][3], 'bR');
    assert.equal(black.castling, '');
    assert.equal(move(start, 'a1a8').castling, 'K');
    start.board[6][6] = 'bP';
    assert.equal(move(start, 'e1g1'), null);
    start.board[6][6] = '';
    delete start.castling;
    assert.equal(move(start, 'e1g1'), null);
});

test('en passant removes the pawn, expires immediately and cannot expose the king', () => {
    const before = position({ a5: 'wK', e5: 'wP', d7: 'bP', h8: 'bK' }, 'b');
    const after = move(before, 'd7d5');
    assert.ok(chess.validState(after));
    const taken = move(after, 'e5d6');
    assert.equal(taken.board[3][3], '');
    assert.equal(taken.board[2][3], 'wP');
    assert.equal(move(move(move(after, 'a5a4'), 'h8h7'), 'e5d6'), null);
    after.board[3][7] = 'bR';
    assert.equal(move(after, 'e5d6'), null);
});

test('promotion is restricted to legal pieces and defaults to a queen', () => {
    const start = position({ a1: 'wK', b7: 'wP', h8: 'bK' });
    assert.equal(move(start, 'b7b8').board[0][1], 'wQ');
    for (const type of 'QRBN') assert.equal(move(start, 'b7b8', type).board[0][1], 'w' + type);
    assert.equal(move(start, 'b7b8', 'K'), null);
});

test('checkmate, stalemate, insufficient material and 75-move draws end play', () => {
    const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'].reduce((s, m) => move(s, m), chess.initial());
    assert.equal(chess.outcome(mate), 'checkmate');
    assert.equal(move(mate, 'a2a3'), null);
    assert.equal(chess.outcome(position({ a8: 'bK', c6: 'wK', b6: 'wQ' }, 'b')), 'stalemate');
    const dead = position({ a1: 'wK', b1: 'wB', h8: 'bK' });
    assert.equal(chess.outcome(dead), 'draw');
    assert.equal(move(dead, 'b1c2'), null);
    const end = position({ a1: 'wK', b1: 'wR', h8: 'bK' });
    end.halfmove = 149;
    assert.equal(chess.outcome(move(end, 'b1b2')), 'draw');
});

test('sync accepts legacy boards and rejects invalid pieces, turns and impossible metadata', () => {
    const { board, currentTurn } = chess.initial();
    const legacy = { board, currentTurn };
    assert.ok(chess.validState(legacy));
    for (const state of [null, {}, { board: [], currentTurn }, { board, currentTurn: 'white' },
        { ...legacy, enPassant: { row: 5, col: 13 } }, { ...legacy, castling: {} },
        { ...legacy, halfmove: -1 }, position({ a1: 'wK', a2: 'bK' })]) {
        assert.equal(chess.validState(state), false);
    }
    board[7][4] = '';
    assert.equal(chess.validState(legacy), false);
    board[7][4] = 'wK';
    board[3][3] = 'xP';
    assert.equal(chess.validState(legacy), false);
});
