"""Build self-contained Pulgram ZIPs without relying on a CDN or npm."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / "samples"
GAMES = {"Chess": "resources.zip", "Gomoku": "resources.zip", "Tic-Tac-Toe": "index.zip"}


TABLE_GAMES = (
    "Draw-and-Guess", "Color-Match", "Multiplayer-Snake",
    "Pulse-Memory", "Chinese-Chess", "Mahjong",
)
GAMES.update({game: "index.zip" for game in TABLE_GAMES})


def package(game, archive):
    base = SAMPLES / game
    entries = {name: base / name for name in ("index.html", "game.js", "style.css")}
    shared = ("table.js", "table.css", "room.js")
    if game not in TABLE_GAMES:
        entries["rules.js"] = base / "rules.js"
        shared = ("board.js", "board.css", "match.js")
    for name in shared:
        entries["shared/" + name] = SAMPLES / "shared" / name
    entries["shared/pulgram-bridge.js"] = ROOT / "sdk/pulgram-bridge.js"
    if game == "Tic-Tac-Toe":
        for name in ("tic_tac_toe.js", "tic_tac_toe.wasm", "tic_tac_toe.cpp", "README.md", "tic-tac-toe.png"):
            entries[name] = base / name
    else:
        for path in (base / "resources").rglob("*"):
            if path.suffix.lower() in (".png", ".mp3", ".wav") and path.is_file():
                entries[path.relative_to(base).as_posix()] = path

    # Shared sources live outside each game in a checkout. Put a local copy
    # under the game's content root in each archive for the Android WebView.
    temp = base / (archive + ".tmp")
    with ZipFile(temp, "w") as output:
        for name, path in sorted(entries.items()):
            data = path.read_bytes()
            if path.suffix in {".html", ".js", ".css", ".md", ".cpp"}:
                data = data.replace(b"\r\n", b"\n")
            if name == "index.html":
                data = data.replace(b"../shared/", b"shared/").replace(b"../../sdk/", b"shared/")
            output.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
    with ZipFile(temp) as check:
        if check.testzip():
            raise ValueError(f"Corrupt archive for {game}")
    temp.replace(base / archive)


if __name__ == "__main__":
    for game, archive in GAMES.items():
        package(game, archive)
