# Pulgram MiniApps

Open [Chess](samples/Chess/index.html), [Gomoku](samples/Gomoku/index.html), or [Tic-Tac-Toe](samples/Tic-Tac-Toe/index.html) in a browser. For a local HTTP preview, run `python -m http.server 8000 --bind 127.0.0.1` from the repository root and browse to [the samples](http://127.0.0.1:8000/samples/).

## Play

- **Two players** share the device. Choose a piece or an empty point, or use the arrow keys and Enter. In Gomoku you can slide to aim and release outside the board to cancel.
- **Computer** lets you take the first turn. Undo takes back your move and the reply.
- **Chat** appears in an embedded Pulgram conversation. Both players open the same game and one taps **Invite player**. The other board joins automatically. Rematches swap sides. Keep one board open to let a returning player recover the game. Closing both boards ends the session.

Chess supports castling, en passant, promotion, checkmate, stalemate, basic insufficient-material draws and the automatic 75-move draw. It does not track repetition or player-claimed draws. Gomoku uses freestyle rules, so five or more stones win.

## Test and package

Run from the repository root with Node.js 22 or later and Python 3.

```sh
node --test tests/*.test.cjs
python scripts/package-games.py
```

The source pages use shared files in `samples/shared` and the SDK in `sdk`. The packager includes these dependencies inside each archive and adjusts the page references. Rebuild after changing a game, its assets, or the shared files. Each archive opens at `index.html`.

| Game | Pulgram package |
| --- | --- |
| Chess | [resources.zip](samples/Chess/resources.zip) |
| Gomoku | [resources.zip](samples/Gomoku/resources.zip) |
| Tic-Tac-Toe | [index.zip](samples/Tic-Tac-Toe/index.zip) |
