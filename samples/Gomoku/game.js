'use strict';

const colors = { black: 'Black', white: 'White' };
const coordinate = (row, col) => 'ABCDEFGHIJKLMNO'[col] + (15 - row);
const star = n => [3, 7, 11].includes(n);

function paint(cell, state, row, col, { lastMove, allowed }) {
    const stone = state.board[row][col];
    const last = lastMove?.row === row && lastMove.col === col;
    cell.className = 'intersection';
    cell.classList.toggle('star', star(row) && star(col));
    cell.classList.toggle('last', last);
    cell.classList.toggle('winning', !!state.line?.some(p => p.row === row && p.col === col));
    cell.dataset.stone = stone || '';
    cell.setAttribute('aria-disabled', String(!allowed || !!stone));
    cell.setAttribute('aria-label', coordinate(row, col) + (stone ? ' ' + colors[stone] : ', empty') + (last ? ', last move' : ''));
}

openBoard({
    ...GomokuRules, id: 'gomoku', title: 'Gomoku', size: 15, focus: 112,
    summary: 'Line up five stones in any direction. Black goes first.',
    help: 'Tap an empty intersection to play. Slide to adjust, then release. Lift outside the board to cancel. The red dot marks the most recent stone.\n\nBuild a row of five or more horizontally, vertically or diagonally. A full board without a winner is a draw.',
    sides: ['black', 'white'], names: colors, firstHint: 'Five in a row',
    choose: (state, row, col, play) => play({ row, col, color: state.currentTurn }),
    end: ({ winner }) => !winner ? null : winner === 'draw' ? { label: 'Draw' } : { winner, label: colors[winner] + ' wins' },
    describe: move => 'Last · ' + coordinate(move.row, move.col),
    paint, setup: enableAiming
});

// Every intersection has a full grid cell as its hit area. Show the entire
// row and column while aiming so the finger never obscures both guides.
function enableAiming(board) {
    let target = null;
    function clear() {
        target?.classList.remove('aim');
        target = null;
        board.classList.remove('aiming');
    }
    function aim(event) {
        clear();
        if (event.touches.length !== 1) return;
        const point = event.touches[0];
        const cell = document.elementFromPoint(point.clientX, point.clientY);
        if (!board.contains(cell) || !cell?.matches('.intersection[aria-disabled="false"]')) return;
        target = cell;
        board.style.setProperty('--aim-x', (Number(cell.dataset.col) + .5) * 100 / 15 + '%');
        board.style.setProperty('--aim-y', (Number(cell.dataset.row) + .5) * 100 / 15 + '%');
        board.classList.add('aiming');
        target.classList.add('aim');
    }
    board.addEventListener('touchstart', aim, { passive: true });
    board.addEventListener('touchmove', aim, { passive: true });
    board.addEventListener('touchcancel', clear);
    board.addEventListener('touchend', event => {
        if (event.cancelable) event.preventDefault(); // Suppress the subsequent tap on the original cell.
        const chosen = target;
        clear();
        chosen?.click();
    }, { passive: false });
}
