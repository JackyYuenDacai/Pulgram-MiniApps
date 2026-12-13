'use strict';

// One host runs the rules. Only the authenticated chat envelope identifies a player.
// Private views are encrypted separately because APP_DATA reaches the whole group.
const PulgramRoom = (() => {
    const token = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-');
    const label = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18) : '';
    const bots = ['Pip', 'Coco', 'Nova', 'Jun', 'Bea', 'Sol', 'Tao', 'Koi', 'Ash', 'Mika', 'Rio'];
    const encode = data => btoa(Array.from(new Uint8Array(data), n => String.fromCharCode(n)).join(''));
    const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const ec = { name: 'ECDH', namedCurve: 'P-256' };
    async function keypair() {
        const pair = await crypto.subtle.generateKey(ec, false, ['deriveKey']);
        return { secret: pair.privateKey, pub: encode(await crypto.subtle.exportKey('raw', pair.publicKey)) };
    }
    async function sharedKey(keys, pub) {
        const peer = await crypto.subtle.importKey('raw', decode(pub), ec, false, []);
        return crypto.subtle.deriveKey({ name: 'ECDH', public: peer }, keys.secret,
            { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    async function seal(key, frame) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const bytes = new TextEncoder().encode(JSON.stringify(frame));
        const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
        return { iv: encode(iv), body: encode(data) };
    }
    async function open(key, packet) {
        const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(packet.iv) }, key, decode(packet.body));
        return JSON.parse(new TextDecoder().decode(bytes));
    }

    return class Room {
        constructor(game, sdk, change, alert) {
            this.game = game;
            this.sdk = sdk;
            this.change = change;
            this.alert = alert;
            this.id = sdk ? sdk.getUserId() : 'local';
            this.offers = new Map();
            this.reset();
            sdk?.setOnMessageReceivedListener(message => {
                this.receive(message).catch(() => this.alert('Could not read a game update. Try syncing again.'));
            });
        }

        reset() {
            clearInterval(this.clock);
            clearTimeout(this.botTimer);
            this.botTimer = null;
            clearTimeout(this.timeout);
            this.phase = 'idle';
            this.local = false;
            this.room = this.host = this.round = null;
            this.state = this.data = this.outcome = null;
            this.keys = this.link = null;
            this.members = [];
            this.names = [];
            this.me = 0;
            this.version = -1;
            this.nonce = 0;
            this.outgoing = Promise.resolve();
            this.generation = 0;
        }

        send(kind, fields = {}, to = null) {
            if (!this.sdk || this.local) return;
            const packet = { game: this.game.id, protocol: 'pulgram.table.1', room: this.room, kind, to, ...fields };
            // Older Android WebViews deliver the JSON inside a quoted script literal.
            try { this.sdk.sendMessage(JSON.stringify(packet).replace(/'/g, '\\u0027')); }
            catch { this.alert('Chat unavailable. Try reconnecting.'); }
        }

        leave() {
            if (this.room && !this.local) {
                if (this.host === this.id) this.send('closed');
                else this.send('leave', {}, this.host);
            }
            this.reset();
            this.offers.clear();
            this.change();
        }

        discover() {
            this.offers.clear();
            this.send('find');
        }

        offer(to) {
            this.send('offer', { name: this.members[0].name, count: this.members.length,
                running: this.phase === 'playing' }, to);
        }

        create(name, local = false) {
            this.reset();
            this.room = token();
            this.local = local;
            this.host = this.id;
            this.members.push({ id: this.id, name: label(name) || 'Host' });
            this.phase = 'waiting';
            if (!local) this.offer();
            this.change();
        }

        async join(room, name) {
            const offer = this.offers.get(room);
            if (!offer || this.phase !== 'idle') return;
            this.room = room;
            this.host = offer.sender;
            this.phase = 'joining';
            this.change();
            this.timeout = setTimeout(() => this.fail('No response. Ask the host to invite you again.'), 9000);
            try {
                this.keys = await keypair();
                if (this.room === room) this.send('join', { pub: this.keys.pub, name: label(name) }, this.host);
            } catch { this.fail('Chat games need a WebView with Web Crypto. Practice still works.'); }
        }

        fail(text) {
            this.reset();
            this.offers.clear();
            this.change();
            this.alert(text);
        }

        async admit(sender, packet) {
            const room = this.room;
            if (typeof packet.pub !== 'string' || packet.pub.length > 160) return;
            const keys = await keypair();
            const key = await sharedKey(keys, packet.pub);
            if (this.room !== room) return;
            let seat = this.members.findIndex(m => m.id === sender);
            if (seat < 0) {
                if (this.phase !== 'waiting' || this.members.length >= this.game.max) return this.send('full', {}, sender);
                seat = this.members.length;
                this.members.push({ id: sender, name: label(packet.name) || 'Player ' + (seat + 1) });
            }
            Object.assign(this.members[seat], { key, pub: keys.pub, nonce: 0 });
            if (this.phase === 'playing') this.publish(seat);
            else this.roster();
        }

        roster() {
            this.names = this.members.map(p => p.name);
            this.members.forEach((m, seat) => {
                if (seat) this.send('roster', { names: this.names, seat, pub: m.pub }, m.id);
            });
            this.change();
        }

        async deliver(member, frame) {
            const encrypted = await seal(member.key, frame);
            if (frame.room === this.room && frame.round === this.round) {
                this.send('private', { ...encrypted, pub: member.pub }, member.id);
            }
        }

        publish(singleSeat = null) {
            // Snake has a public board. Send one packet per tick for the whole room.
            const shared = this.game.realtime && this.version > 0 && singleSeat === null;
            const frame = { room: this.room, round: this.round, version: this.version, generation: this.generation,
                names: this.names, outcome: this.outcome };
            if (shared && !this.local) this.send('board', { frame: { ...frame, data: this.game.view(this.state, 0) } });
            if (!shared && !this.local) this.members.forEach((member, seat) => {
                if (!seat || !member.id || (singleSeat !== null && seat !== singleSeat)) return;
                this.deliver(member, { ...frame, seat, data: this.game.view(this.state, seat) })
                    .catch(() => this.alert('Could not send a board update.'));
            });
            if (singleSeat === null) {
                this.data = this.game.view(this.state, 0);
                this.change();
            }
        }

        start(count) {
            if (this.host !== this.id || (!this.local && this.members.filter(m => m.id).length < 2)) return;
            clearInterval(this.clock);
            clearTimeout(this.botTimer);
            this.botTimer = null;
            this.members = this.members.filter(m => m.id);
            const n = Math.min(this.game.max, Math.max(this.game.min, this.members.length, Number(count) || 0));
            while (this.members.length < n) this.members.push({ id: null, name: bots[this.members.length - 1] + ' · CPU' });
            this.names = this.members.map(m => m.name);
            this.phase = 'playing';
            this.round = token();
            this.generation++;
            this.version = -1;
            this.outcome = null;
            this.state = this.game.initial(n, this.members.map(m => !m.id));
            this.commit();
            if (this.game.tick) this.clock = setInterval(() => {
                if (this.game.tick(this.state, this.members.map(m => !m.id))) this.commit();
            }, this.game.tickMs || 1000);
        }

        commit() {
            this.version++;
            this.outcome = this.game.result(this.state);
            this.publish();
            if (this.outcome) {
                clearInterval(this.clock);
                clearTimeout(this.botTimer);
                this.botTimer = null;
            } else this.schedule();
        }

        schedule() {
            if (this.game.realtime || this.botTimer || this.outcome) return;
            const seats = [this.game.turn(this.state)].flat().filter(i => this.members[i] && !this.members[i].id);
            if (!seats.length) return;
            this.botTimer = setTimeout(() => {
                this.botTimer = null;
                const active = [this.game.turn(this.state)].flat();
                for (const i of seats) {
                    if (!active.includes(i) || this.members[i]?.id) continue;
                    const move = this.game.bot(this.state, i);
                    if (move && this.act(i, move)) return;
                }
                this.schedule();
            }, this.game.botDelay || 600);
        }

        act(seat, action) {
            if (!action || this.outcome || !this.state) return false;
            if (!this.game.act(this.state, seat, action)) return false;
            if (!this.game.realtime || this.game.result(this.state)) this.commit();
            return true;
        }

        play(action) {
            if (this.phase !== 'playing' || this.outcome) return;
            if (this.host === this.id) return this.act(0, action);
            const move = { action, version: this.version, round: this.round, nonce: ++this.nonce };
            if (this.game.realtime) this.send('act', move, this.host);
            else return this.sendAction(move);
        }

        sendAction(move) {
            // Other guessers also receive chat data. Seal the move before the bridge
            // sees it and keep quick consecutive strokes in the order they were drawn.
            const key = this.link.key;
            this.outgoing = this.outgoing.then(async () => {
                if (move.round !== this.round) return;
                const encrypted = await seal(key, move);
                if (move.round === this.round) this.send('act', encrypted, this.host);
            }).catch(() => this.alert('Could not send your move. Try syncing again.'));
            return this.outgoing;
        }

        accept(frame) {
            if (frame?.room !== this.room || !Number.isSafeInteger(frame.version) || !Array.isArray(frame.names) ||
                frame.names.length > this.game.max || frame.names.some(n => typeof n !== 'string')) return;
            if (!Number.isSafeInteger(frame.generation) || frame.generation < this.generation) return;
            if (frame.generation === this.generation && (this.round !== frame.round || frame.version <= this.version)) return;
            if (frame.seat !== undefined) this.me = frame.seat;
            if (!frame.names[this.me] || !Number.isInteger(this.me)) return;
            clearTimeout(this.timeout);
            this.phase = 'playing';
            this.round = frame.round;
            this.generation = frame.generation;
            this.version = frame.version;
            this.names = frame.names;
            this.data = frame.data;
            this.outcome = frame.outcome;
            this.change();
        }

        async receive(message) {
            const sender = message?.senderId;
            if (!sender || sender === this.id || this.local || (message.type && message.type !== 'APP_DATA')) return;
            let p;
            try { p = JSON.parse(message.content); } catch { return; }
            if (p?.protocol !== 'pulgram.table.1' || p.game !== this.game.id || (p.to && p.to !== this.id)) return;
            const owner = this.host === this.id;
            if (p.kind === 'find' && owner) {
                if (this.phase === 'waiting' || this.members.some(m => m.id === sender)) this.offer(sender);
                return;
            }
            if (p.kind === 'offer' && this.phase === 'idle' && typeof p.room === 'string') {
                this.offers.set(p.room, { sender, name: label(p.name), running: p.running, count: p.count });
                this.change();
                return;
            }
            if (p.kind === 'closed' && this.offers.get(p.room)?.sender === sender) {
                this.offers.delete(p.room);
                if (this.phase === 'idle') this.change();
            }
            if (!this.room || p.room !== this.room) return;
            if (owner) {
                const seat = this.members.findIndex(m => m.id === sender);
                if (p.kind === 'join') return this.admit(sender, p);
                if (seat <= 0) return;
                if (p.kind === 'leave') {
                    if (this.phase === 'playing') {
                        this.members[seat] = { id: null, name: bots[seat - 1] + ' · CPU' };
                        this.names[seat] = this.members[seat].name;
                        this.game.onLeave?.(this.state, seat);
                        this.commit();
                    } else { this.members.splice(seat, 1); this.roster(); }
                } else if (p.kind === 'sync') {
                    if (this.state) this.publish(seat);
                    else this.roster();
                } else if (p.kind === 'act' && this.state) {
                    const member = this.members[seat];
                    if (!this.game.realtime) {
                        const key = member.key;
                        member.incoming = (member.incoming || Promise.resolve())
                            .then(() => open(key, p)).catch(() => null);
                        p = await member.incoming;
                        if (!p || member !== this.members[seat] || key !== member.key) return;
                    }
                    if (p.round !== this.round || !Number.isSafeInteger(p.nonce) || p.nonce <= member.nonce) return;
                    member.nonce = p.nonce;
                    if (!this.game.realtime && Number.isInteger(this.game.turn(this.state)) && p.version !== this.version) {
                        return this.publish(seat);
                    }
                    this.act(seat, p.action);
                }
                return;
            }
            if (sender !== this.host) return;
            if (p.kind === 'closed') return this.fail('The host closed the room.');
            if (p.kind === 'full') return this.fail('This table is full or already playing.');
            if (p.kind === 'roster' && !this.round && Array.isArray(p.names) && p.names.length <= this.game.max) {
                clearTimeout(this.timeout);
                this.phase = 'waiting';
                this.names = p.names.map(label);
                this.me = p.seat;
                this.change();
            }
            if (p.kind === 'private' && this.keys) {
                const room = this.room;
                if (this.link?.pub !== p.pub) this.link = { pub: p.pub, key: await sharedKey(this.keys, p.pub) };
                const frame = await open(this.link.key, p);
                if (room === this.room) this.accept(frame);
            }
            if (p.kind === 'board' && this.game.realtime && this.round && p.frame?.round === this.round) this.accept(p.frame);
        }
    };
})();
