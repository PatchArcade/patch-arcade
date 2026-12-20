[![Patch Arcade. Spot the bug in three tries. Play the daily puzzle.](art/cover.png)](https://patcharcade.github.io/patch-arcade/)

# Patch Arcade

[Play today’s puzzle](https://patcharcade.github.io/patch-arcade/) · [Download the offline game](https://github.com/PatchArcade/patch-arcade/releases/latest/download/patch-arcade.html) · [Write a puzzle](CONTRIBUTING.md)

A shop gives a discount on orders of $50 or more. A $50 cart still costs $50. Which line would you change?

That’s [puzzle #001](https://patcharcade.github.io/patch-arcade/?p=1). Each round starts with a short program and a surprising result. Select a line or press its number. You have three tries before the game shows the one-line fix and explains it.

## Play with a friend

Send a challenge to someone who knows [JavaScript](https://patcharcade.github.io/patch-arcade/?p=2), [SQL](https://patcharcade.github.io/patch-arcade/?p=3) or [Python](https://patcharcade.github.io/patch-arcade/?p=4). After a round, **Copy result** gives you an answer-free link to the exact puzzle. Open **Scorecard** to preview and save a PNG. Try to beat each other’s score.

The daily puzzle changes at midnight UTC and cycles through the collection. Practice mode leaves your daily streak alone. Progress lives in your browser. The game has no accounts, ads, analytics or runtime dependencies. Snippets are rendered as text.

## Back up your streak

Choose **Back up / restore** beside your streak, then **Create encrypted backup**. Save the restore link (a code in the offline edition) and store the recovery key separately. Save each item before copying the next. Every backup has a new key, and the game cannot recover a lost key. Make a fresh backup after your next win.

Open the link, or paste a link or code into **Back up / restore**. Enter its key and choose **Preview restore**. Review the number of new days, then choose **Restore wins** or **Cancel**. Opening a link alone leaves your wins unchanged. After saving new wins, the game records a random backup identifier in this browser. It rejects repeat restores of that backup while the record remains. Previewing, canceling or entering a wrong key leaves the backup usable.

This check is local to the site and browser profile. Other devices, separate offline copies and browsers with cleared site data can still restore the same backup. A global single-use link would require shared state across devices.

New backups use Web Crypto on HTTPS, localhost and supported offline browsers. Only daily win dates go into the encrypted backup. Older unencrypted links and codes are no longer accepted. If you still have your wins in the original browser, create an encrypted backup there before clearing site data.

Streaks are personal records. Anyone with both items can restore a backup, and players control their own browser storage. Use **Copy result** to share a challenge with friends.

## Run it locally

Clone the repository and run `python -m http.server 8000 --bind 127.0.0.1` from the project root. Open [localhost:8000](http://localhost:8000/). No install step is needed.

With Node.js 20 or newer, run `node --test` for the puzzle and scoring checks. Run `node offline.js` to bundle the artwork, puzzles and game into a single HTML file.

## Add your first puzzle

Start with a bug you remember fixing. Make it small enough to understand on a phone. [The contributing guide](CONTRIBUTING.md) shows the exact format. You can also [suggest an idea](https://github.com/PatchArcade/patch-arcade/issues/new?template=puzzle.yml) or [pick a first issue](https://github.com/PatchArcade/patch-arcade/issues?q=is%3Aopen+label%3A%22good+first+issue%22).

Released under the [MIT License](LICENSE).
