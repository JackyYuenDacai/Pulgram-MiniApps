# Pulgram MiniApps

Open [the game launcher](index.html) from an extracted copy of this repository. All nine games work offline. For a local HTTP preview, run `python -m http.server 8000 --bind 127.0.0.1` from the repository root and visit [the launcher](http://127.0.0.1:8000/).

## Chat rooms and practice

| Game | Seats | How to play | Pulgram package |
| --- | --- | --- | --- |
| [Draw & Guess](samples/Draw-and-Guess/index.html) | 2–12 | Take turns sketching a secret word. Guess before the timer runs out. | [ZIP](samples/Draw-and-Guess/index.zip) |
| [Color Match Cards](samples/Color-Match/index.html) | 2–8 | Match the color or symbol, use action cards and finish your hand first. | [ZIP](samples/Color-Match/index.zip) |
| [Multiplayer Snake](samples/Multiplayer-Snake/index.html) | 2–10 | Swipe or steer with the arrow keys or WASD. Survive the arena for up to 90 seconds. | [ZIP](samples/Multiplayer-Snake/index.zip) |
| [Pulse Memory](samples/Pulse-Memory/index.html) | 2–6 | Repeat five rounds of light and sound patterns. Vibration depends on device support. | [ZIP](samples/Pulse-Memory/index.zip) |
| [Chinese Chess](samples/Chinese-Chess/index.html) | 2 | Trap the opposing general. Stalemate is a win for the player who caused it. | [ZIP](samples/Chinese-Chess/index.zip) |
| [Mahjong](samples/Mahjong/index.html) | 4 | Form four sets and a pair or seven different pairs. Claim a discard to win, chow or pung. | [ZIP](samples/Mahjong/index.zip) |

Open the same game in the same Pulgram chat. One person chooses **Create room**. Friends choose **Join** or use **Find rooms** to see the invite. The host selects the number of seats and chooses **Start game** once a friend joins. Computers fill any open seats.

Keep the host's game open. The host runs the rules, so closing that game ends the session. Guests can reopen the game, find the room and rejoin. Choosing **Leave** during play hands the seat to a computer. If a game update goes missing, use the sync button in the waiting room or game options.

Open a page in a browser or launch it in standalone mode for practice against computers. Use **Game options** to change the table size for the next game. Tap **How to play** for individual controls and rules.

### Game variants

- Draw & Guess uses a small built-in collection of drawings for computer turns and sketch recognition.
- Chinese Chess uses casual draw rules. The third occurrence of a position or 60 full moves without a capture ends the game in a draw.
- Mahjong plays one hand with 136 tiles. It omits flowers, kongs, bonus scoring and minimum points.

### Multiplayer implementation

The six room games use Pulgram's existing `APP_DATA` bridge. Chat play requires a WebView with Web Crypto in a secure context. The host processes moves in memory and sends each guest a separate view encrypted with a per-seat key. Guests also encrypt their moves and guesses before sending them back, except for Snake's public steering commands. This keeps hands and prompts out of other guests' views. The host can see the full game. Snake shares a single public board after the opening update to keep traffic down.

## Two-player board games

[Chess](samples/Chess/index.html), [Gomoku](samples/Gomoku/index.html) and [Tic-Tac-Toe](samples/Tic-Tac-Toe/index.html) use a separate two-player invitation flow.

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
