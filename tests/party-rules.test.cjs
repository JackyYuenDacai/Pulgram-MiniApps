const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadGame(name) {
    const context = {window:{}, Math:Object.create(Math)};
    let seed = 13;
    context.Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../samples',name,'game.js'),'utf8'),context);
    return context.window.mini;
}
const cards = loadGame('Color-Match');
const snake = loadGame('Multiplayer-Snake');
const pulse = loadGame('Pulse-Memory');

test('only the owner gets the hand, and illegal moves are rejected', () => {
    const s = cards.initial(8);
    const v = cards.view(s,3);
    assert.equal(v.hand.length,5);
    assert.equal(v.deck,undefined);
    assert.equal(v.hands,undefined);
    assert.equal(cards.act(s,1,{type:'draw'}),false);
    assert.equal(cards.act(s,0,{type:'play',index:99}),false);
    s.color=0;
    s.pile=[{color:0,symbol:0}];
    s.hands[0]=[{color:1,symbol:1},{color:-1,symbol:9}];
    assert.equal(cards.act(s,0,{type:'play',index:0}),false);
    assert.equal(cards.act(s,0,{type:'play',index:1,color:5}),false);
    assert.equal(cards.act(s,0,{type:'play',index:1,color:2}),true);
    assert.equal(s.color,2);
});

test('draw two, reverse and skip obey turn order', () => {
    for (const [symbol,next] of [[6,2],[7,3],[8,2]]) {
        const s=cards.initial(4);
        s.hands[0][0]={color:s.color,symbol};
        assert(cards.act(s,0,{type:'play',index:0}));
        assert.equal(s.turn,next);
        assert.equal(s.hands[1].length,symbol===8?7:5);
    }
});

test('full card matches conserve all 64 cards through reshuffles', () => {
    for (let n=2;n<=8;n++) {
        const s=cards.initial(n);
        for (let i=0;i<1200 && !cards.result(s);i++) {
            assert(cards.act(s,s.turn,cards.bot(s,s.turn)));
            assert.equal(s.pile.length+s.deck.length+s.hands.flat().length,64);
        }
        assert.ok(cards.result(s));
        assert.equal(cards.act(s,s.turn,{type:'draw'}),false);
    }
});

test('snake countdown, turn queue and eating', () => {
    const s=snake.initial(2);
    assert.equal(snake.act(s,1,{start:true}),false);
    assert.equal(snake.tick(s,[]),false);
    assert.ok(snake.act(s,0,{start:true}));
    for(let i=0;i<15;i++) snake.tick(s,[]);
    assert.equal(s.phase,'running');
    assert.equal(snake.act(s,0,{dir:3}),false);
    assert(snake.act(s,0,{dir:2}));
    assert.equal(snake.act(s,0,{dir:0}),false);
    assert(snake.act(s,0,{dir:3}));
    s.food=[s.snakes[0].body[0]+28];
    snake.tick(s,[]);
    assert.equal(s.snakes[0].body.length,4);
    assert.equal(s.snakes[0].score,1);
    snake.tick(s,[]);
    assert.equal(s.snakes[0].dir,3);
});

test('simultaneous collisions, wall hits and ties', () => {
    const create=()=>{
        const s=snake.initial(2);
        s.phase='running';
        s.food=[];
        return s;
    };
    let s=create();
    s.snakes[0].body=[32,31,30]; s.snakes[1].body=[34,35,36];
    snake.tick(s,[]);
    assert.equal(s.winner,-1);
    assert.equal(snake.tick(s,[]),false);
    s=create();
    s.snakes[0].body=[27,26,25];
    snake.tick(s,[]);
    assert.equal(s.winner,1);
    s=create();
    s.snakes[0].body=[32,31,30]; s.snakes[1].body=[33,34,35];
    snake.tick(s,[]);
    assert.equal(s.winner,-1);
});

test('up to ten snakes start separately and finish within 90 seconds of play', () => {
    for (const n of [2,4,10]) {
        const s=snake.initial(n);
        assert.equal(new Set(s.snakes.flatMap(p=>p.body)).size,n*3);
        snake.act(s,0,{start:true});
        for(let i=0;i<465;i++) snake.tick(s,Array(n).fill(true));
        assert.ok(snake.result(s));
    }
});

test('pulse sequence private to active seat, prefix scoring and perfect bonus', () => {
    const s=pulse.initial(3);
    s.sequence=[2,3,1];
    assert.equal(pulse.view(s,1).sequence.length,0);
    assert.equal(pulse.act(s,1,{sequence:s.sequence}),false);
    assert.equal(pulse.act(s,0,{sequence:[2,3]}),false);
    assert.equal(pulse.act(s,0,{sequence:[2,4,1]}),false);
    assert(pulse.act(s,0,{sequence:[2,0,1]}));
    assert.equal(s.scores[0],1);
    assert(pulse.act(s,1,{sequence:s.sequence}));
    assert.equal(s.scores[1],5);
});

test('six players each receive five complete patterns of increasing length', () => {
    const s=pulse.initial(6);
    for(let i=0;i<30;i++) {
        assert.equal(s.sequence.length,3+Math.floor(i/6));
        assert(pulse.act(s,s.turn,{sequence:s.sequence}));
    }
    assert.ok(s.scores.every(n=>n===35));
    assert.match(pulse.result(s),/Tie/);
    assert.equal(pulse.act(s,0,{sequence:s.sequence}),false);
});

const { webcrypto } = require('node:crypto');
const Room = vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '../samples/shared/room.js'), 'utf8') + '\nPulgramRoom',
    {
        crypto: webcrypto, atob, btoa, TextEncoder, TextDecoder,
        setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}
    }
);

for (const name of ['Draw-and-Guess', 'Color-Match', 'Multiplayer-Snake', 'Pulse-Memory', 'Chinese-Chess', 'Mahjong']) {
    test(name + ' starts with a full room and replaces a departing player', async () => {
        const game = loadGame(name);
        const packets = [], notices = [];
        const devices = Array.from({length: game.max}, (_, i) => {
            const senderId = String(i + 1);
            return new Room(game, {
                getUserId: () => senderId,
                setOnMessageReceivedListener() {},
                sendMessage: content => packets.push({ senderId, type: 'APP_DATA', content })
            }, () => {}, message => notices.push(message));
        });
        async function flush() {
            while (packets.length) {
                const message = packets.shift();
                await Promise.all(devices.map(d => d.receive(message)));
            }
        }
        const [host, ...guests] = devices;
        host.create('Player 1');
        await flush();
        for (const guest of guests) {
            await guest.join(host.room, 'Player ' + guest.id);
            await flush();
            assert.equal(guest.phase, 'waiting');
        }
        async function settle() {
            // Encryption finishes asynchronously after the host accepts a change.
            for (let i = 0; i < 100 && guests.some(d => d.version !== host.version); i++) {
                await new Promise(resolve => setTimeout(resolve, 5));
                await flush();
            }
            assert.deepEqual(notices, []);
            for (const d of guests) assert.equal(d.version, host.version);
        }
        host.start(game.max);
        await settle();
        devices.forEach((device, i) => {
            assert.equal(device.phase, 'playing');
            assert.equal(device.me, i);
            assert.equal(device.names.length, game.max);
            assert.equal(device.names[i], 'Player ' + device.id);
            assert.ok(device.data);
        });
        const last = guests.pop();
        last.leave();
        await flush();
        await settle();
        assert.equal(host.members.at(-1).id, null);
        if (name === 'Draw-and-Guess') assert.equal(host.state.botSeats.at(-1), true);
        for (const guest of guests) assert.match(guest.names.at(-1), /CPU/);
    });
}
