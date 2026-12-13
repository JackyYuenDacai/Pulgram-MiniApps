'use strict';

const TicRules = (() => {
    const lines = [[0,1,2], [3,4,5], [6,7,8], [0,3,6], [1,4,7], [2,5,8], [0,4,8], [2,4,6]];
    const initial = () => ({ board: Array(9).fill(''), currentTurn: 'X' });

    function end({ board }) {
        const line = lines.find(([a,b,c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
        if (line) return { winner: board[line[0]], line, label: board[line[0]] + ' wins' };
        return board.includes('') ? null : { label: 'Draw' };
    }

    function play(state, move) {
        const index = move?.index;
        if (!Number.isInteger(index) || index < 0 || index >= 9 || state.board[index] ||
            move.side !== state.currentTurn || end(state)) return null;
        const board = state.board.slice();
        board[index] = move.side;
        return { board, currentTurn: state.currentTurn === 'X' ? 'O' : 'X' };
    }

    function validState(state) {
        const board = state?.board;
        if (!Array.isArray(board) || board.length !== 9 || board.some(v => !['', 'X', 'O'].includes(v))) return false;
        const diff = board.filter(x => x === 'X').length - board.filter(x => x === 'O').length;
        if (![0, 1].includes(diff) || state.currentTurn !== (diff ? 'O' : 'X')) return false;
        if (!end(state)) return true;
        // The last move must finish the game, never continue an already won board.
        return board.some((v, i) => v && v !== state.currentTurn &&
            !end({ board: board.map((p, j) => i === j ? '' : p) }));
    }

    function computer(state) {
        const options = [4, 0, 2, 6, 8, 1, 3, 5, 7];
        function search(position, depth, alpha, beta) {
            const result = end(position);
            if (result) return { score: result.winner ? depth - 10 : 0 };
            let best = { score: -Infinity };
            for (const index of options) {
                const move = { index, side: position.currentTurn };
                const next = play(position, move);
                if (!next) continue;
                const score = -search(next, depth + 1, -beta, -alpha).score;
                if (score > best.score) best = { score, move };
                alpha = Math.max(alpha, score);
                if (alpha >= beta) break;
            }
            return best;
        }
        return search(state, 0, -Infinity, Infinity).move;
    }
    return { initial, play, end, validState, computer };
})();
