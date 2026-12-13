const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.join(__dirname, '../samples/Draw-and-Guess/game.js');
const context = { window:{}, Date:{ now:() => 5000 } };
vm.runInNewContext(fs.readFileSync(source, 'utf8'), context);
const game = context.window.mini;
function submit(state, seat, type, fields = {}) {
    return game.act(state,seat,{ type, round:state.round, ...fields });
}
function expire(s) {
    s.end = 4999;
    assert.ok(game.tick(s));
}

test('only the artist can see the prompt or change the sketch', () => {
    const s = game.initial(3);
    assert.equal(game.view(s,1).clue,s.word);
    assert.ok(!JSON.stringify(game.view(s,0)).includes(s.word));
    assert.equal(game.view(s,0).deck,undefined);
    assert.ok(!submit(s,1,'guess',{text:s.word}));
    const mark = game.bot(s,1).mark;
    assert.ok(!submit(s,0,'stroke',{mark}));
    assert.ok(submit(s,1,'stroke',{mark}));
    assert.ok(!submit(s,2,'clear'));
    assert.ok(submit(s,1,'undo'));
    assert.equal(s.strokes.length,0);
    for (const bad of ['',{},'00___','stext','00AA','00@@@','01'+'AAA'.repeat(201)]) {
        assert.ok(!submit(s,1,'stroke',{mark:bad}));
    }
    for (let i = 0; i < 100; i++) submit(s,1,'stroke',{mark});
    assert.ok(s.strokes.length <= 75);
    assert.ok(JSON.stringify(game.view(s,0)).length < 5500);
    assert.ok(submit(s,1,'clear'));
    assert.equal(s.strokes.length,0);
});

test('first and subsequent correct answers score once and stay hidden until the reveal', () => {
    const s = game.initial(3);
    s.word = 'ice cream';
    assert.ok(!submit(s,0,'guess',{text:'  '}));
    assert.ok(submit(s,0,'guess',{text:'ICE-CREAM'}));
    assert.ok(!submit(s,0,'guess',{text:'icecream'}));
    assert.deepEqual(Array.from(s.scores),[10,5,0]);
    const v = game.view(s,2);
    assert.equal(v.duration,9000);
    assert.ok(!JSON.stringify(v).includes('ICE-CREAM'));
    assert.ok(submit(s,2,'guess',{text:'Ice Cream'}));
    assert.equal(s.phase,'reveal');
    assert.deepEqual(Array.from(s.scores),[10,7,7]);
    assert.equal(game.view(s,0).clue,'ice cream');
    expire(s);
    assert.equal(s.artist,2);
    assert.equal(s.strokes.length,0);
    assert.ok(!game.act(s,0,{type:'guess',round:1,text:s.word}));
});

test('hints, timeout, pass and final results work in 2 and 12 seat rooms', () => {
    for (const n of [2,12]) {
        const s = game.initial(n);
        const seen = new Set();
        while (!game.result(s)) {
            assert.ok(!seen.has(s.word));
            seen.add(s.word);
            s.end = 30000;
            assert.ok(game.tick(s));
            assert.equal(game.view(s,(s.artist+1)%n).clue[0],s.word[0]);
            if (s.round%2) expire(s);
            else assert.ok(submit(s,s.artist,'pass'));
            assert.equal(s.phase,'reveal');
            expire(s);
        }
        assert.equal(seen.size,n === 2 ? 4 : n);
        assert.equal(game.turn(s).length,0);
        assert.ok(!game.tick(s));
        assert.ok(!submit(s,s.artist,'pass'));
    }
});

test('every computer sketch is valid, and the shape matcher reads the picture rather than the prompt', () => {
    const s = game.initial(2,[true,false]);
    assert.equal(game.bot(s,0),null);
    for (const word of [s.word,...s.deck]) {
        s.word = word;
        s.strokes = [];
        for (let action; (action = game.bot(s,1)); ) assert.ok(game.act(s,1,action), word);
        assert.ok(s.strokes.length >= 2,word);
        s.nextGuess = 0;
        s.word = 'unrelated';
        assert.equal(game.bot(s,0)?.text,word);
    }
});
