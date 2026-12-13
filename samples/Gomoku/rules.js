const GomokuRules = (() => {
    const size = 15;
    const axes = [[0, 1], [1, 0], [1, 1], [1, -1]];
    const inside = value => Number.isInteger(value) && value >= 0 && value < size;
    const other = color => color === 'black' ? 'white' : 'black';

    function initial() {
        return {
            board: Array.from({ length: size }, () => Array(size).fill(null)),
            currentTurn: 'black', winner: null, line: []
        };
    }

    // Count both ends of a run as if a stone were placed on the candidate.
    function run(board, row, col, color, dr, dc) {
        let start = 0, end = 0, open = 0;
        const at = i => board[row + i * dr]?.[col + i * dc];
        while (at(start - 1) === color) start--;
        while (at(end + 1) === color) end++;
        if (at(start - 1) === null) open++;
        if (at(end + 1) === null) open++;
        return { start, end, length: end - start + 1, open };
    }

    // A single move can complete two lines. Include every winning stone once.
    function winningCells(board, color) {
        const cells = new Set();
        for (let row = 0; row < size; row++) {
            for (let col = 0; col < size; col++) {
                if (board[row][col] !== color) continue;
                for (const [dr, dc] of axes) {
                    if (board[row - dr]?.[col - dc] === color) continue;
                    const { length } = run(board, row, col, color, dr, dc);
                    if (length < 5) continue;
                    for (let i = 0; i < length; i++) cells.add((row + i * dr) * size + col + i * dc);
                }
            }
        }
        return cells;
    }

    function validState(state) {
        const { board, currentTurn, winner, line } = state || {};
        if (!Array.isArray(board) || board.length !== size) return false;
        let black = 0, white = 0;
        for (const row of board) {
            if (!Array.isArray(row) || row.length !== size) return false;
            for (const cell of row) {
                if (cell === 'black') black++;
                else if (cell === 'white') white++;
                else if (cell !== null) return false;
            }
        }
        if (black < white || black > white + 1 || currentTurn !== (black === white ? 'black' : 'white')) return false;
        const last = other(currentTurn);
        const cells = winningCells(board, last);
        if (winningCells(board, currentTurn).size) return false;
        if (winner !== (cells.size ? last : black + white === size * size ? 'draw' : null)) return false;
        if (cells.size) {
            // Removing the final stone must undo every win on the board.
            const copy = board.map(row => row.slice());
            const possible = Array.from(cells).some(index => {
                const row = Math.floor(index / size), col = index % size;
                copy[row][col] = null;
                const won = winningCells(copy, last).size > 0;
                copy[row][col] = last;
                return !won;
            });
            if (!possible) return false;
        }
        if (line === undefined) return true; // Original players sent no highlights.
        if (!Array.isArray(line) || line.length !== cells.size) return false;
        for (const cell of line) {
            if (!inside(cell?.row) || !inside(cell.col) || !cells.delete(cell.row * size + cell.col)) return false;
        }
        return true;
    }

    function play(state, move) {
        const { row, col, color } = move || {};
        if (!inside(row) || !inside(col) || !validState(state) || state.winner ||
            color !== state.currentTurn || state.board[row][col] !== null) return null;
        const board = state.board.map(line => line.slice());
        board[row][col] = color;
        const line = Array.from(winningCells(board, color), index =>
            ({ row: Math.floor(index / size), col: index % size }));
        const winner = line.length ? color : board.some(rank => rank.includes(null)) ? null : 'draw';
        return { board, currentTurn: other(color), winner, line };
    }

    function strength(board, row, col, color) {
        let score = 0;
        for (const [dr, dc] of axes) {
            const { length, open } = run(board, row, col, color, dr, dc);
            if (length >= 5) return Infinity;
            if (open) score += [0, 0, 5, 90, 1200][length] * (open === 2 ? 4 : 1);
        }
        return score;
    }

    function computer(state) {
        if (!validState(state) || state.winner) return null;
        const { board, currentTurn: color } = state;
        let best = null, bestScore = -Infinity;
        for (let row = 0; row < size; row++) {
            for (let col = 0; col < size; col++) {
                if (board[row][col] !== null) continue;
                const attack = strength(board, row, col, color);
                if (attack === Infinity) return { row, col, color };
                const defense = strength(board, row, col, other(color));
                const score = attack + 0.9 * defense - Math.hypot(row - 7, col - 7);
                if (score > bestScore) {
                    bestScore = score;
                    best = { row, col, color };
                }
            }
        }
        return best;
    }

    return { initial, play, validState, computer };
})();
