const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const rules = vm.runInNewContext(fs.readFileSync(require.resolve('../samples/Tic-Tac-Toe/rules.js'), 'utf8') + '\nTicRules');

function sequence(...cells) {
    return cells.reduce((s, index) => rules.play(s, { side: s.currentTurn, index }), rules.initial());
}

test('a square can be used only once and the turn must match', () => {
    const s = sequence(4);
    assert.equal(rules.play(s, { side: 'X', index: 1 }), null);
    for (const index of [4, -1, 9, '1', 2.5]) assert.equal(rules.play(s, { side: 'O', index }), null);
    assert.equal(s.board[4], 'X');
});

test('play stops at a win or draw', () => {
    for (const s of [sequence(0, 3, 1, 4, 2), sequence(0, 1, 3, 4, 8, 7), sequence(2, 0, 4, 1, 6)]) {
        assert.equal(rules.end(s).line.length, 3);
        assert.equal(rules.play(s, { side: s.currentTurn, index: 5 }), null);
        assert.ok(rules.validState(s));
    }
    const draw = sequence(0, 1, 2, 4, 3, 5, 7, 6, 8);
    assert.equal(rules.end(draw).label, 'Draw');
    assert.ok(rules.validState(draw));
    assert.ok(!rules.validState({ board: [...'XXXOOO', '', '', ''], currentTurn: 'X' }));
});

test('computer blocks a fork and takes a win', () => {
    assert.ok([1, 3, 5, 7].includes(rules.computer(sequence(0, 4, 8)).index));
    assert.equal(rules.computer(sequence(0, 3, 1, 4, 8)).index, 5);
});
