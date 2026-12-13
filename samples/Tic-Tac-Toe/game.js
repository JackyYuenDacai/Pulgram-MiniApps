'use strict';

// The existing C++ sample reads these globals through emscripten::val.
var BoardValues, movesPendingLabel = 'pending', noWinnerLabel = 'draw', emptyBlock = '';
var Module = { onRuntimeInitialized() { wasmReady = true; } };
let wasmReady = false;

// Android may serve WASM as application/octet-stream. Supply the bytes directly.
// File previews and devices without WASM use the same JS rules as the computer.
if (location.protocol !== 'file:' && window.WebAssembly) {
    fetch('tic_tac_toe.wasm').then(response => {
        if (!response.ok) throw new Error('WASM unavailable');
        return response.arrayBuffer();
    }).then(bytes => {
        Module.wasmBinary = new Uint8Array(bytes);
        const script = document.createElement('script');
        script.src = 'tic_tac_toe.js';
        document.head.append(script);
    }).catch(() => { wasmReady = false; });
}

function result(state) {
    if (!wasmReady) return TicRules.end(state);
    const { board } = state;
    BoardValues = [board.slice(0, 3), board.slice(3, 6), board.slice(6)];
    const status = Module.tic_tac_toe();
    if (status === movesPendingLabel) return null;
    if (status === noWinnerLabel) return { label: 'Draw' };
    return TicRules.end(state); // Get the winning cells for the highlight.
}

function paint(cell, state, row, col, { lastMove, result, allowed }) {
    const index = row * 3 + col;
    const side = state.board[index];
    cell.className = 'tile';
    cell.classList.toggle('winning', !!result?.line?.includes(index));
    cell.classList.toggle('latest', lastMove?.index === index);
    cell.setAttribute('aria-label', 'Row ' + (row + 1) + ', column ' + (col + 1) + ', ' + (side || 'empty'));
    cell.setAttribute('aria-disabled', String(!allowed || !!side));
    if (cell.dataset.mark === side) return;
    cell.dataset.mark = side;
    cell.innerHTML = !side ? '' : '<svg viewBox="0 0 100 100" aria-hidden="true">' +
        (side === 'X' ? '<path d="M22 22L78 78M78 22L22 78"/>' : '<circle cx="50" cy="50" r="33"/>') + '</svg>';
}

openBoard({
    ...TicRules, id: 'tictactoe', title: 'Tic-Tac-Toe', size: 3, focus: 4,
    summary: 'Connect three marks in a row before your opponent does.',
    help: 'X opens the game. Take turns choosing empty tiles. Horizontal, vertical and diagonal lines all count.\n\nPlay both sides on one device or challenge the computer as X.',
    names: { X: 'X', O: 'O' }, sides: ['X', 'O'], firstHint: 'Three in a row',
    describe: (_, ply) => ply + (ply === 1 ? ' move' : ' moves'),
    choose: (state, row, col, play) => play({ index: row * 3 + col, side: state.currentTurn }),
    end: result, paint
});
