# Tic-Tac-Toe in Pulgram

Choose two players on one device, a game against the computer, or a match in a Pulgram chat. X starts each round.

The C++ evaluator in `tic_tac_toe.cpp` runs through Emscripten. The JavaScript rules handle the computer opponent, highlight winning lines, and let the board work while WebAssembly loads or when it is unavailable.

To rebuild the evaluator with [Emscripten](https://emscripten.org/docs/getting_started/downloads.html), run the following command in this directory.

```sh
emcc --bind -o tic_tac_toe.js tic_tac_toe.cpp
```

Serve the repository root to preview the source, or extract the complete `index.zip` to play the packaged version.
