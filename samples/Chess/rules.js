const ChessRules = (() => {
    const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const adjacent = [...straight, ...diagonal];
    const knights = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
    const directions = { B: diagonal, R: straight, Q: adjacent, N: knights, K: adjacent };
    const corners = { 0: 'q', 7: 'k', 56: 'Q', 63: 'K' };
    const other = side => side === 'w' ? 'b' : 'w';
    const inside = n => Number.isInteger(n) && n >= 0 && n < 8;
    const same = (a, b) => a.row === b?.row && a.col === b?.col;

    function initial() {
        const back = side => Array.from('RNBQKBNR', letter => side + letter);
        const empty = Array.from({ length: 4 }, () => Array(8).fill(''));
        return {
            board: [back('b'), Array(8).fill('bP'), ...empty, Array(8).fill('wP'), back('w')],
            currentTurn: 'w', castling: 'KQkq', enPassant: null, halfmove: 0
        };
    }

    // Attacks differ from legal moves. Even a pinned piece defends a square.
    function threatened(board, row, col, side) {
        const enemy = other(side);
        if (knights.some(([dr, dc]) => board[row + dr]?.[col + dc] === enemy + 'N')) return true;
        for (const [dr, dc] of adjacent) {
            const diagonalRay = dr !== 0 && dc !== 0;
            for (let distance = 1; distance < 8; distance++) {
                const piece = board[row + dr * distance]?.[col + dc * distance];
                if (piece === '') continue;
                if (!piece || piece[0] === side) break;
                if (piece[1] === 'Q' || piece[1] === (diagonalRay ? 'B' : 'R')) return true;
                if (distance === 1 && (piece[1] === 'K' ||
                    (piece[1] === 'P' && diagonalRay && dr === (side === 'w' ? -1 : 1)))) return true;
                break;
            }
        }
        return false;
    }

    function inCheck(board, side) {
        const row = board.findIndex(line => line.includes(side + 'K'));
        return row < 0 || threatened(board, row, board[row].indexOf(side + 'K'), side);
    }

    // Old Pulgram snapshots omit move history, so never infer castling rights from a board.
    function validState(state) {
        const { board, currentTurn, castling = '', enPassant, halfmove = 0 } = state || {};
        if (!['w', 'b'].includes(currentTurn) || !Array.isArray(board) || board.length !== 8 ||
            typeof castling !== 'string' || !/^K?Q?k?q?$/.test(castling) ||
            !Number.isSafeInteger(halfmove) || halfmove < 0 || halfmove > 150) return false;
        for (const line of board) {
            if (!Array.isArray(line) || line.length !== 8) return false;
            for (const piece of line) {
                if (piece !== '' && (typeof piece !== 'string' || !/^[wb][KQRBNP]$/.test(piece))) return false;
            }
        }
        const pieces = board.flat();
        for (const side of ['w', 'b']) {
            if (pieces.filter(p => p === side + 'K').length !== 1 ||
                pieces.filter(p => p === side + 'P').length > 8 ||
                pieces.filter(p => p[0] === side).length > 16) return false;
        }
        if ([...board[0], ...board[7]].some(p => p[1] === 'P')) return false;
        if (enPassant != null) {
            const { row, col } = enPassant;
            const step = currentTurn === 'w' ? -1 : 1;
            if (row !== (step === -1 ? 2 : 5) || !inside(col) || board[row][col] ||
                board[row + step][col] || board[row - step][col] !== other(currentTurn) + 'P') return false;
        }
        return !inCheck(board, other(currentTurn));
    }

    function afterMove(board, from, to, promotion = 'Q') {
        const copy = board.map(line => line.slice());
        const piece = board[from.row][from.col];
        copy[from.row][from.col] = '';
        if (piece[1] === 'P' && from.col !== to.col && !board[to.row][to.col]) {
            copy[from.row][to.col] = ''; // En passant can expose a rook's line.
        }
        if (piece[1] === 'K' && Math.abs(from.col - to.col) === 2) {
            const rook = to.col === 6 ? 7 : 0;
            copy[from.row][(from.col + to.col) / 2] = board[from.row][rook];
            copy[from.row][rook] = '';
        }
        copy[to.row][to.col] = piece[1] === 'P' && (to.row === 0 || to.row === 7)
            ? piece[0] + promotion : piece;
        return copy;
    }

    function moves(state, row, col) {
        if (!inside(row) || !inside(col)) return [];
        const { board, currentTurn: side, castling = '', enPassant } = state;
        const piece = board[row][col];
        if (piece[0] !== side) return [];
        const type = piece[1], candidates = [];
        if (type === 'P') {
            const step = side === 'w' ? -1 : 1;
            const next = row + step;
            if (board[next]?.[col] === '') {
                candidates.push({ row: next, col });
                if (row === (side === 'w' ? 6 : 1) && !board[row + 2 * step][col]) {
                    candidates.push({ row: row + 2 * step, col });
                }
            }
            for (const file of [col - 1, col + 1]) {
                const target = board[next]?.[file];
                const to = { row: next, col: file };
                if ((target && target[0] !== side && target[1] !== 'K') ||
                    (same(to, enPassant) && !target && board[row][file] === other(side) + 'P')) {
                    candidates.push(to);
                }
            }
        } else {
            const range = type === 'N' || type === 'K' ? 1 : 7;
            for (const [dr, dc] of directions[type]) {
                for (let n = 1; n <= range; n++) {
                    const r = row + dr * n, c = col + dc * n;
                    const target = board[r]?.[c];
                    if (target == null || target[0] === side || target[1] === 'K') break;
                    candidates.push({ row: r, col: c });
                    if (target) break;
                }
            }
            if (type === 'K' && col === 4 && row === (side === 'w' ? 7 : 0) &&
                castling && !threatened(board, row, col, side)) {
                for (const rook of [0, 7]) {
                    const step = rook === 7 ? 1 : -1;
                    if (castling.includes(corners[row * 8 + rook]) && board[row][rook] === side + 'R' &&
                        !board[row][4 + step] && !board[row][4 + 2 * step] && (rook === 7 || !board[row][1]) &&
                        !threatened(board, row, 4 + step, side)) {
                        candidates.push({ row, col: 4 + 2 * step });
                    }
                }
            }
        }
        return candidates.filter(to => !inCheck(afterMove(board, { row, col }, to), side));
    }

    function automaticDraw(state) {
        if (state.halfmove >= 150) return true;
        const pieces = state.board.flat();
        const material = pieces.filter(p => p && p[1] !== 'K');
        if (material.some(p => 'PQR'.includes(p[1]))) return false;
        if (material.length <= 1) return true;
        if (material.some(p => p[1] === 'N')) return false;
        const colors = new Set();
        pieces.forEach((p, i) => {
            if (p[1] === 'B') colors.add((Math.floor(i / 8) + i % 8) % 2);
        });
        return colors.size === 1;
    }

    function play(state, from, to, promotion = 'Q') {
        if (!from || !to || !['Q', 'R', 'B', 'N'].includes(promotion) ||
            !moves(state, from.row, from.col).some(dest => same(dest, to)) || automaticDraw(state)) return null;
        const { board, currentTurn: side } = state;
        const piece = board[from.row][from.col];
        let castling = state.castling || '';
        if (piece[1] === 'K') castling = castling.replace(side === 'w' ? /[KQ]/g : /[kq]/g, '');
        for (const square of [from, to]) {
            const right = corners[square.row * 8 + square.col];
            if (right) castling = castling.replace(right, '');
        }
        return {
            board: afterMove(board, from, to, promotion),
            currentTurn: other(side), castling,
            enPassant: piece[1] === 'P' && Math.abs(from.row - to.row) === 2
                ? { row: (from.row + to.row) / 2, col: to.col } : null,
            halfmove: piece[1] === 'P' || board[to.row][to.col] ? 0 : (state.halfmove || 0) + 1
        };
    }

    function outcome(state) {
        const check = inCheck(state.board, state.currentTurn);
        const canMove = state.board.some((line, row) =>
            line.some((piece, col) => piece[0] === state.currentTurn && moves(state, row, col).length));
        if (!canMove) return check ? 'checkmate' : 'stalemate';
        if (automaticDraw(state)) return 'draw';
        return check ? 'check' : null;
    }

    return { initial, moves, play, outcome, validState };
})();
