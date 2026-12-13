const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(path.join(__dirname, '../samples/shared/room.js'), 'utf8');

// A shared chat delivers the same envelope to every device, including the sender.
// Real Web Crypto protects the hands. Only network delivery and timers are simulated.
function table() {
    const devices = new Map(), packets = [], pending = [], timers = new Map();
    const schedule = callback => { const handle = {}; timers.set(handle, callback); return handle; };
    const cancel = handle => timers.delete(handle);
    const Room = vm.runInNewContext(source + '\nPulgramRoom', {
        crypto: webcrypto, atob, btoa, TextEncoder, TextDecoder,
        setTimeout: schedule, clearTimeout: cancel, setInterval: schedule, clearInterval: cancel
    });
    const game = {
        id: 'test', min: 2, max: 3,
        initial: n => ({ n, steps: [] }),
        view: (s, seat) => ({ hand: 'hidden-card-' + seat, steps: s.steps.slice() }),
        turn: s => s.steps.length % s.n,
        act(s, seat, action) {
            if (seat !== this.turn(s) || !action?.pass) return false;
            s.steps.push(seat);
            return true;
        },
        bot: () => ({ pass: true }),
        result: s => s.steps.length === s.n ? 'Finished' : null
    };
    function connect(id) {
        const device = { notices: [] };
        devices.set(id, device);
        const sdk = {
            getUserId: () => id,
            setOnMessageReceivedListener: fn => { device.onMessage = fn; },
            sendMessage: content => packets.push({ senderId: id, type: 'APP_DATA', content })
        };
        const room = new Room(game, sdk, () => {}, message => device.notices.push(message));
        // The SDK does not await callbacks. Track the promises so test order
        // never depends on how quickly this machine encrypts a frame.
        for (const method of ['receive', 'deliver', 'sendAction']) {
            const original = room[method].bind(room);
            room[method] = (...args) => {
                const promise = original(...args);
                pending.push(promise);
                return promise;
            };
        }
        return room;
    }
    async function flush(drop = () => false) {
        const sent = [];
        while (pending.length || packets.length) {
            if (pending.length) await Promise.all(pending.splice(0));
            if (!packets.length) continue;
            const envelope = packets.shift();
            const packet = JSON.parse(envelope.content);
            sent.push({ packet, envelope });
            assert.ok(sent.length < 100, 'unexpected message loop');
            for (const [id, device] of devices) {
                if (!drop(id, packet)) device.onMessage(envelope);
            }
        }
        return sent;
    }
    const host = connect('a'), guest = connect('b'), third = connect('c');
    async function start() {
        host.create('A');
        await flush();
        assert.ok(guest.offers.has(host.room));
        await guest.join(host.room, 'B');
        await flush();
        await third.join(host.room, 'C');
        await flush();
        assert.equal(guest.phase, 'waiting');
        assert.deepEqual(Array.from(third.names), ['A', 'B', 'C']);
        host.start(3);
        return flush();
    }
    return { host, guest, third, start, flush, timers, connect, devices };
}

test('one private view per seat, unreadable by a third participant', async () => {
    const { host, guest, third, start } = table();
    const frames = (await start()).filter(({ packet }) => packet.kind === 'private');
    assert.equal(frames.length, 2);
    for (const [seat, room] of [host, guest, third].entries()) {
        assert.equal(room.phase, 'playing');
        assert.equal(room.me, seat);
        assert.equal(room.data.hand, 'hidden-card-' + seat);
    }
    assert.ok(frames.every(({ envelope }) => !envelope.content.includes('hidden-card-')));
    const { packet } = frames.find(f => f.packet.to === 'b');
    const decode = s => Buffer.from(s, 'base64');
    const publicKey = await webcrypto.subtle.importKey('raw', decode(packet.pub),
        { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const otherKey = await webcrypto.subtle.deriveKey({ name: 'ECDH', public: publicKey },
        third.keys.secret, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    await assert.rejects(webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(packet.iv) },
        otherKey, decode(packet.body)), { name: 'OperationError' });
    assert.equal(third.data.hand, 'hidden-card-2');
});

test('only chat identity grants a seat, and duplicate actions and old views are ignored', async () => {
    const { host, guest, third, start, flush } = table();
    const first = await start();
    const pass = { pass: true, seat: 0 };
    guest.play(pass);
    await flush();
    assert.equal(host.version, 0);
    host.play(pass);
    await flush();
    guest.play(pass);
    const messages = await flush();
    const action = messages.find(m => m.packet.kind === 'act');
    assert.deepEqual(host.state.steps, [0, 1]);
    await host.receive(action.envelope);
    await host.receive({ ...action.envelope, senderId: 'unknown' });
    await host.receive({ ...action.envelope, senderId: 'c', type: 'TEXT' });
    const stale = first.find(m => m.packet.to === 'b');
    await guest.receive(stale.envelope);
    await guest.receive({ ...stale.envelope, senderId: 'c' });
    await flush();
    for (const room of [host, guest, third]) assert.equal(room.version, 2);
    assert.equal(host.outcome, null);
});

test('a lost update recovers on a stale action, and a returning guest can rejoin', async () => {
    const { host, guest, start, flush, connect } = table();
    await start();
    host.play({ pass: true });
    await flush((id, packet) => id === 'b' && packet.kind === 'private');
    assert.equal(guest.version, 0);
    guest.play({ pass: true });
    await flush();
    assert.equal(guest.version, 1);
    assert.equal(host.version, 1);
    const back = connect('b');
    back.discover();
    await flush();
    await back.join(host.room, 'B');
    await flush();
    assert.equal(back.me, 1);
    assert.equal(back.data.hand, 'hidden-card-1');
    back.play({ pass: true });
    await flush();
    assert.deepEqual(host.state.steps, [0, 1]);
});

test('a rematch cannot be rewound by a delayed opening packet from the prior round', async () => {
    const { host, guest, third, start, flush } = table();
    const first = await start();
    for (const room of [host, guest, third]) {
        room.play({ pass: true });
        await flush();
    }
    assert.equal(guest.outcome, 'Finished');
    const oldRound = guest.round;
    host.start(3);
    await flush((id, packet) => id === 'c' && packet.kind === 'private');
    assert.notEqual(guest.round, oldRound);
    await guest.receive(first.find(m => m.packet.to === 'b').envelope);
    assert.equal(guest.round, host.round);
    host.play({ pass: true });
    await flush();
    third.send('sync', {}, third.host);
    await flush();
    assert.equal(third.round, host.round);
    assert.equal(third.version, 1);
});

test('leaving passes the seat to a bot, and closing releases the remaining room and timers', async () => {
    const { host, guest, third, start, flush, timers } = table();
    await start();
    host.play({ pass: true });
    await flush();
    guest.leave();
    await flush();
    assert.equal(guest.phase, 'idle');
    assert.equal(guest.keys, null);
    assert.equal(host.members[1].id, null);
    assert.equal(timers.size, 1);
    host.leave();
    await flush();
    assert.equal(timers.size, 0);
    assert.equal(third.phase, 'idle');
    assert.equal(third.link, null);
    assert.equal(third.data, null);
});

test('private moves hide guesses and a modified message cannot change the board', async () => {
    const { host, guest, start, flush } = table();
    await start();
    host.play({ pass: true });
    await flush();
    guest.play({ pass: true, guess: 'secret-guess' });
    const messages = await flush((id, packet) => id === 'a' && packet.kind === 'act');
    const { packet, envelope } = messages.find(m => m.packet.kind === 'act');
    assert.ok(!envelope.content.includes('secret-guess'));
    const changed = { ...packet, body: packet.body.slice(4) };
    await host.receive({ ...envelope, content: JSON.stringify(changed) });
    assert.equal(host.version, 1);
    await host.receive(envelope);
    await flush();
    assert.equal(host.version, 2);
});
