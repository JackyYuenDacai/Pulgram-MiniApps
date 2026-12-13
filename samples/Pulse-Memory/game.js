'use strict';
(() => {
    const pulses = [[110],[330],[90,85,90],[65,55,65,55,65]];
    const labels = ['Tap','Hold','Double','Triple'];
    const patterns = n => Array.from({ length:n }, () => Math.floor(Math.random() * 4));
    const initial = n => ({ scores:Array(n).fill(0), level:1, turn:0, sequence:patterns(3), last:null, ended:false });
    function act(s, seat, a) {
        const seq = a?.sequence;
        if (s.ended || seat !== s.turn || !Array.isArray(seq) || seq.length !== s.sequence.length ||
            seq.some(v=>!Number.isInteger(v) || v<0 || v>3)) return false;
        let hit = 0;
        while (hit < seq.length && seq[hit] === s.sequence[hit]) hit++;
        const points = hit === seq.length ? hit + 2 : hit;
        s.scores[seat] += points;
        s.last = {seat, points, hit, total:seq.length};
        s.turn = (seat+1) % s.scores.length;
        if (s.turn === 0) {
            if (s.level === 5) { s.ended = true; return true; }
            s.level++;
        }
        s.sequence = patterns(s.level+2);
        return true;
    }
    const view = (s, i) => ({ level:s.level, scores:s.scores, turn:s.turn, last:s.last, ended:s.ended,
        sequence: !s.ended && i === s.turn ? s.sequence : [] });
    function bot(s,i) {
        if (s.ended || s.turn !== i) return null;
        return { sequence:s.sequence.map(p => Math.random() > .055 + s.level * .02 ? p : (p+1)%4) };
    }
    function result(s) {
        if (!s.ended) return null;
        const best = Math.max(...s.scores), tied = s.scores.filter(n=>n===best).length > 1;
        return (tied ? 'Tie game' : 'Player ' + (s.scores.indexOf(best) + 1) + ' wins') + ' · ' + best + ' points';
    }

    let timers = [], audio, sound = true, haptics = true, signature = '';
    const later = (fn, delay) => timers.push(setTimeout(fn, delay));
    function cleanup() {
        timers.forEach(clearTimeout);
        timers = [];
        signature = '';
        if (haptics && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(0);
    }
    function unlock() {
        if (!sound || !window.AudioContext) return;
        try {
            audio ??= new AudioContext();
            if (audio.state === 'suspended') audio.resume().catch(()=>{});
        } catch { sound = false; }
    }
    function signal(id, element) {
        element.classList.add('lit');
        const pattern = pulses[id];
        if (haptics && navigator.vibrate) {
            try { navigator.vibrate(pattern.slice()); } catch { /* lights are always available */ }
        }
        let offset = 0;
        pattern.forEach((duration,i) => {
            if (sound && audio && i % 2 === 0) {
                const osc = audio.createOscillator(), gain = audio.createGain();
                const start = audio.currentTime + offset / 1000;
                osc.frequency.value = [330,440,554,659][id];
                gain.gain.setValueAtTime(.001,start);
                gain.gain.exponentialRampToValueAtTime(.16,start+.012);
                gain.gain.exponentialRampToValueAtTime(.001,start+duration/1000);
                osc.connect(gain).connect(audio.destination);
                osc.start(start); osc.stop(start+duration/1000+.01);
            }
            offset += duration;
        });
        later(()=>element.classList.remove('lit'), Math.max(offset,220));
    }
    function render(root,v,ctx) {
        const key = [ctx.round,v.level,v.turn,v.ended].join('/');
        if (signature === key) return;
        cleanup();
        signature = key;
        const own = ctx.me === v.turn && !v.ended;
        root.innerHTML = `<div class="pm-wrap">
            <div class="pm-scores"></div>
            <div class="pm-stage">
                <div class="pm-label">ROUND ${v.level} / 5</div>
                <div class="pm-cue" aria-live="polite"></div>
                <div class="pm-track" aria-hidden="true"></div>
                <div class="pm-pads"></div>
                <button class="pm-play">Play pattern</button>
                <div class="pm-note"></div>
            </div>
            <div class="pm-settings"></div>
        </div>`;
        const $ = q => root.querySelector(q);
        v.scores.forEach((score,i)=>{
            const tag = document.createElement('span');
            tag.textContent = (i+1) + ' · ' + ctx.names[i] + '   ';
            const points = document.createElement('b');
            points.textContent = score;
            tag.append(points);
            if (i === v.turn && !v.ended) tag.className='active';
            $('.pm-scores').append(tag);
        });
        const cue = $('.pm-cue'), launch = $('.pm-play'), note = $('.pm-note');
        cue.textContent = v.ended ? 'Final scores' : own ? 'Remember the pattern' : ctx.names[v.turn] + ' is playing';
        launch.hidden = !own;
        note.textContent = v.last ? ctx.names[v.last.seat] + ' · ' + v.last.hit + ' of ' + v.last.total + ' correct  +'
            + v.last.points : 'Watch the lights, then repeat them in order.';
        const dots = Array.from({length:v.level+2},()=>{
            const dot = document.createElement('i');
            $('.pm-track').append(dot);
            return dot;
        });
        const guesses = [];
        let ready = false;
        const pads = labels.map((name,index)=>{
            const pad = document.createElement('button');
            pad.className = 'pm-pad tone-' + index;
            pad.disabled = true;
            const widths = [[17],[52],[14,14],[10,10,10]][index];
            pad.innerHTML = '<span>' + widths.map(w=>'<i style="width:'+w+'px"></i>').join('') + '</span>' + name;
            pad.onclick = () => {
                if (!ready || signature !== key) return;
                signal(index,pad);
                dots[guesses.length].className = 'tone-' + index;
                guesses.push(index);
                if (guesses.length === v.sequence.length) {
                    ready = false;
                    pads.forEach(p=>p.disabled=true);
                    const perfect = guesses.every((p,i)=>p === v.sequence[i]);
                    cue.textContent = perfect ? 'Perfect!' : 'Pattern complete';
                    later(()=>ctx.send({sequence:guesses.slice()}), 520);
                } else cue.textContent = 'Your turn · ' + guesses.length + ' / ' + v.sequence.length;
            };
            $('.pm-pads').append(pad);
            return pad;
        });
        launch.onclick = () => {
            unlock();
            launch.hidden = true;
            cue.textContent = 'Watch closely';
            note.textContent = 'Wait until the pads unlock.';
            v.sequence.forEach((id,i)=>later(()=>{
                dots[i].className = 'tone-'+id;
                cue.textContent = labels[id];
                signal(id,pads[id]);
            }, i*650 + 230));
            later(()=>{
                dots.forEach(dot=>dot.className='');
                ready = true;
                pads.forEach(p=>p.disabled=false);
                cue.textContent = 'Your turn';
                note.textContent = 'Tap each pad once per flash.';
            }, v.sequence.length*650+230);
        };
        function toggle(label, active, action) {
            const button = document.createElement('button');
            function set(enabled) {
                button.textContent = label + (enabled ? ' on' : ' off');
                button.setAttribute('aria-pressed',String(enabled));
            }
            set(active);
            button.onclick = ()=>{
                const on = button.getAttribute('aria-pressed') !== 'true';
                action(on);
                set(on);
            };
            $('.pm-settings').append(button);
        }
        if (window.AudioContext) toggle('Sound', sound, on=>{ sound=on; unlock(); });
        if (navigator.vibrate) toggle('Vibration', haptics, on=>{ haptics=on; navigator.vibrate(on?70:0); });
    }
    window.mini = {id:'pulse',title:'Pulse Memory', min:2,max:6,initial,act,view,turn:s=>s.turn,bot,botDelay:1550,
        result, render, cleanup,
        help:'Play five rounds. Each turn starts with a new pattern of lights, tones and optional vibration. Watch first, then tap one pad per flash. Even Hold, Double and Triple need only one tap.\n\nEach correct step before the first mistake earns a point. A perfect pattern earns two bonus points. The highest score wins.'};
})();
