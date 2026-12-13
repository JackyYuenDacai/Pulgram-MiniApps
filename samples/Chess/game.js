'use strict';

const chessNames = { w: 'White', b: 'Black' };
const pieces = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };
const squareName = ({ row, col }) => 'abcdefgh'[col] + (8 - row);
const sameSquare = (cell, row, col) => cell?.row === row && cell.col === col;
let selected = null, destinations = [];

function clearSelection() {
    selected = null;
    destinations = [];
}

function choose(state, row, col, play, render, ask) {
    const piece = state.board[row][col];
    if (selected && destinations.some(p => sameSquare(p, row, col))) {
        const from = selected;
        const moving = state.board[from.row][from.col];
        const submit = promotion => play({ from, to: { row, col }, piece: moving, promotion });
        if (moving[1] === 'P' && (row === 0 || row === 7)) {
            ask('Promote pawn', 'Choose a piece.', [...'QRBN'].map(p => [pieces[p], () => submit(p)]));
        } else submit('Q');
        return;
    }
    if (piece[0] === state.currentTurn && !sameSquare(selected, row, col)) {
        selected = { row, col };
        destinations = ChessRules.moves(state, row, col);
    } else clearSelection();
    render();
}

function paint(cell, state, row, col, { lastMove, flip, allowed }) {
    const piece = state.board[row][col];
    const name = squareName({ row, col });
    const target = destinations.some(p => sameSquare(p, row, col));
    const checked = piece === state.currentTurn + 'K' && ['check', 'checkmate'].includes(ChessRules.outcome(state));
    cell.className = 'square ' + ((row + col) % 2 ? 'dark' : 'light');
    cell.classList.toggle('selected', sameSquare(selected, row, col));
    cell.classList.toggle('last', sameSquare(lastMove?.from, row, col) || sameSquare(lastMove?.to, row, col));
    cell.classList.toggle('checked', checked);
    cell.classList.toggle('legal', target);
    cell.classList.toggle('capture', target && !!piece);
    cell.dataset.rank = col === (flip ? 7 : 0) ? name[1] : '';
    cell.dataset.file = row === (flip ? 0 : 7) ? name[0] : '';
    cell.setAttribute('aria-label', name + (piece ? ' ' + chessNames[piece[0]] + ' ' + pieces[piece[1]] : '') + (target ? ', legal move' : ''));
    cell.setAttribute('aria-pressed', String(sameSquare(selected, row, col)));
    cell.setAttribute('aria-disabled', String(!allowed || (!target && piece[0] !== state.currentTurn)));
    if (cell.dataset.piece === piece) return;
    cell.dataset.piece = piece;
    cell.replaceChildren();
    if (!piece) return;
    const img = new Image();
    img.src = 'resources/pieces-basic-png/' + chessNames[piece[0]].toLowerCase() + '-' + pieces[piece[1]].toLowerCase() + '.png';
    img.alt = '';
    img.draggable = false;
    cell.append(img);
}

function playChess(state, move) {
    if (!move?.from || !move.to || move.piece !== state.board[move.from.row]?.[move.from.col]) return null;
    return ChessRules.play(state, move.from, move.to, move.promotion);
}

function endChess(state) {
    const status = ChessRules.outcome(state);
    if (status === 'checkmate') {
        const winner = state.currentTurn === 'w' ? 'b' : 'w';
        return { winner, label: 'Checkmate · ' + chessNames[winner] };
    }
    if (status === 'draw' || status === 'stalemate') return { label: status === 'stalemate' ? 'Stalemate' : 'Draw' };
    return null;
}

// A small, bounded opponent for WebViews. Prefer mate and safe material gains.
function computer(state) {
    const value = p => ({ Q: 9, R: 5, B: 3, N: 3, P: 1 })[p?.[1]] || 0;
    function eachMove(position, visit) {
        position.board.forEach((line, row) => line.forEach((piece, col) => {
            if (piece[0] !== position.currentTurn) return;
            for (const to of ChessRules.moves(position, row, col)) visit({ from: { row, col }, to, piece });
        }));
    }
    let best, score = -Infinity;
    eachMove(state, move => {
        const next = playChess(state, move);
        const outcome = ChessRules.outcome(next);
        const { row, col } = move.to;
        let loss = 0;
        eachMove(next, ({ to }) => { loss = Math.max(loss, value(next.board[to.row][to.col])); });
        const gain = value(state.board[row][col]) + value(next.board[row][col]) - value(move.piece);
        const center = 7 - Math.abs(row - 3.5) - Math.abs(col - 3.5);
        const rank = outcome === 'checkmate' ? Infinity : gain - loss + (outcome === 'check' ? .4 : 0) + center * .06 + Math.random() * .18;
        if (rank > score) { score = rank; best = move; }
    });
    return best;
}

openBoard({
    id: 'chess', title: 'Chess', size: 8, focus: 52, flip: true,
    summary: 'Trap the other king in checkmate. White moves first.',
    help: 'Select a piece to see legal moves, then choose a marked square. Rings mark captures. Select the piece again to cancel.\n\nTo castle, move your king two squares. A pawn on the far rank can become a queen, rook, bishop or knight.',
    sides: ['w', 'b'], names: chessNames, firstHint: 'Select a piece',
    initial: ChessRules.initial, validState: ChessRules.validState, play: playChess,
    end: endChess, check: s => ChessRules.outcome(s) === 'check',
    describe: move => squareName(move.from) + ' → ' + squareName(move.to),
    clear: clearSelection, choose, paint, computer
});
