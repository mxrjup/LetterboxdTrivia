<h1 align="center"><img src="docs/title.svg" alt="Who rated this?" width="100%"></h1>

<p align="center">
<b>A film party game for 3 to 8 friends.</b><br>
Each friend plays on their own phone or computer. The questions come from the real Letterboxd data of the group.<br>
Who gave this film half a star? Somebody in this room did.
</p>

<p align="center">
<a href="#how-a-game-works">How a game works</a> &nbsp;·&nbsp;
<a href="#the-five-questions">The five questions</a> &nbsp;·&nbsp;
<a href="#install">Install</a> &nbsp;·&nbsp;
<a href="#put-it-online">Put it online</a> &nbsp;·&nbsp;
<a href="#test">Test</a> &nbsp;·&nbsp;
<a href="#privacy">Privacy</a>
</p>

<p align="center">
<img src="docs/home.webp" alt="The home screen on a phone: create a game, or type a room code to join one" width="31%">
<img src="docs/demo.gif" alt="One question on a phone: the player selects two friends and confirms. The answer appears, and the players move to their new places in the ranking." width="31%">
<img src="docs/end.webp" alt="The end screen: lea_regarde wins with 21 points, and two players share place 3" width="31%">
</p>

## How a game works

<table>
<tr>
<td width="33%"><img src="docs/summary.webp" alt="The import on a phone: 72 films, 66 ratings and 15 hearts, and the player is ready to play"></td>
<td width="33%"><img src="docs/lobby.webp" alt="The lobby: a room code, six players with their characters, and 10, 15 or 20 questions"></td>
<td width="33%"><img src="docs/reveal.webp" alt="The reveal: the correct players, the vote of each player, and the points"></td>
</tr>
<tr>
<td valign="top"><b>1. Bring your films.</b> Type your Letterboxd username. The app reads your public film list. You do this one time only: the phone remembers you.</td>
<td valign="top"><b>2. Open a room.</b> Share the link or the 6 letters. Each player selects a character. The host selects 10, 15 or 20 questions.</td>
<td valign="top"><b>3. Accuse your friends.</b> You have 30 seconds to vote. Then all screens show the answer, who voted for what, and the new ranking.</td>
</tr>
</table>

If a phone locks, reloads or loses the network, the player comes back to the current question with the same score.

## The five questions

<table>
<tr>
<td width="33%"><img src="docs/q1.webp" alt="Who gave this film half a star?"></td>
<td width="33%"><img src="docs/q2.webp" alt="Who has watched this film?"></td>
<td width="33%"><img src="docs/q6.webp" alt="Who gave this film a heart?"></td>
</tr>
<tr>
<td align="center"><b>Who gave this rating?</b></td>
<td align="center"><b>Who watched it?</b></td>
<td align="center"><b>Who gave it a heart?</b></td>
</tr>
<tr>
<td><img src="docs/q4.webp" alt="What rating did paulo give this film? Five large stars to select a rating"></td>
<td><img src="docs/q5.webp" alt="They disagree on this film. Who liked it more, tomtom77 or ninaonfilm?"></td>
</tr>
<tr>
<td align="center"><b>Guess a friend's rating</b></td>
<td align="center"><b>Who liked it more?</b></td>
</tr>
</table>

| Question | Points |
|---|---|
| Rating, watched, heart | **+3** for each correct player that you select, **−2** for each wrong one |
| Guess a friend's rating | **+3** for the nearest guess. The friend also gets **+3** if they remember their own rating exactly |
| Who liked it more? | **+3** if correct, **−1** if wrong. The two players of the question do not vote |

No vote gives 0 points. A total score can go below 0.

## On a computer, and in French

The same room can have phones and computers. Each player selects English or French on the home screen.

<p align="center">
<img src="docs/wide-q1.webp" alt="A question on a computer, in English" width="49%">
<img src="docs/wide-reveal-fr.webp" alt="The reveal of the same question on a computer, in French" width="49%">
</p>

## Under the hood

Laravel (PHP) and MariaDB or SQLite. No build step, no WebSocket server: the phones ask the server for news about once per second. The server controls the questions, the timer, the votes and the scores. Before the reveal, it never sends the answer or the vote of a different player to a phone.

### How the films arrive

1. A player types a username. The app writes it in the table `imports`.
2. A small program on a different server, the worker (in a private repository), asks the app for the next username. It reads the public film pages one after the other and sends the films back. The app never calls the worker, so the worker needs no open port.
3. The app saves the films. This library is the copy that all games use: Letterboxd is not asked again.

Two things change a library later. "Update" in the profile reads all films again, at most once in 24 hours, and the old library stays until the new one is complete. And when a player creates or joins a game 24 hours or more after their last game, the app reads their public RSS feed and adds the new films.

The app and the worker have the same secret, `WORKER_KEY`. Without a worker, new players see "We cannot get your films now", and all players with a library can play.

**The second way:** only when Letterboxd or the worker does not answer, that page also offers the ZIP file that a member can export from Letterboxd. This works on a computer only, because the export does not work on phones: a phone shows what to do. `public/js/import.js` reads the file in the browser and sends only the username, titles, years, ratings and hearts.

## Install

You need PHP 8.3 or newer, and Composer. On Ubuntu or Debian:

```sh
sudo apt install php-cli php-mbstring php-intl php-xml php-sqlite3 php-mysql php-curl unzip composer
```

Then, in the folder of the project:

```sh
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --force
```

This uses SQLite, one file in `database/`. For MariaDB, change the `DB_` lines in `.env` before the last command.

For the posters, write your TMDB API key (v3) in `.env` as `TMDB_API_KEY`. Without a key, the game shows only the title and the year. The key stays on the server.

## Start, and open it on your phones

```sh
PHP_CLI_SERVER_WORKERS=8 php artisan serve --host=0.0.0.0 --port=8000 --no-reload
```

1. Connect the computer and the phones to the same Wi-Fi.
2. Find the address of the computer: `hostname -I` (Linux), `ipconfig getifaddr en0` (Mac) or `ipconfig` (Windows).
3. On each phone, open `http://THAT-ADDRESS:8000`, for example `http://192.168.1.20:8000`.

If a phone cannot open the page, the firewall of the computer blocks port 8000 (on Ubuntu: `sudo ufw allow 8000/tcp`). Without the variable `PHP_CLI_SERVER_WORKERS`, PHP answers one phone at a time and the game is slow. Windows does not support this variable: use WSL there.

## Put it online

These steps are for Infomaniak web hosting. The app also runs on any Apache with PHP and MariaDB.

1. In the [Manager](https://manager.infomaniak.com), open the hosting, and the site. Set PHP 8.4. Install the free SSL certificate (Let's Encrypt).
2. In "Databases", create a database and its user with all rights. Keep the server name (`....myd.infomaniak.com`), the database name, the user and the password.
3. In "FTP / SSH", open "Web SSH", and paste:

   ```sh
   cd ~/sites && git clone https://github.com/mxrjup/LetterboxdTrivia.git who-rated-this && bash who-rated-this/deploy.sh
   ```

   The script asks for the values of step 2 and for the TMDB key. It writes them in `.env` on the server with a new `WORKER_KEY`, installs the app, and checks PHP, the database, TMDB and the Letterboxd feed. Give the worker the same key: `grep WORKER_KEY .env`.
4. In the advanced settings of the site, change its folder to `/sites/who-rated-this/public`. The site is online now. Never use the folder `who-rated-this` itself.

To update the app later, run `bash ~/sites/who-rated-this/deploy.sh` again. To run only the checks: `php artisan check USERNAME`. Errors are in `storage/logs/`. No cron job is necessary.

## Test

```sh
vendor/bin/phpunit        # server: questions, points, selection, rooms, posters, RSS, delete
npm install
npm run test:french       # the French texts, and the rules of the ZIP file
npx playwright install chromium
npm run test:phones       # full games with phones and computers, in English and French, and the longest cases in 12 sizes
```

The tests use invented players, invented TMDB and Letterboxd servers, and an invented import worker.

## Where things are

| Part | Files |
|---|---|
| Import by username | `app/Imports.php`, `app/Http/Controllers/ImportController.php` |
| Import of the ZIP file | `public/js/import.js` |
| Library, RSS, posters | `app/Library.php`, `app/Letterboxd.php`, `app/Tmdb.php` |
| Rules: questions and points, selection, live game | `app/Game/Question.php`, `Picker.php`, `Room.php` |
| Screens on a phone, and what each button does | `public/js/app.js`, `public/js/ui.js`, `public/css/app.css` |
| Screens on a computer (window of 900 x 500 or larger) | `public/js/wide.js`, `public/css/wide.css` |
| French texts | `public/js/lang.js` |

`Room.php` knows nothing about the database or HTTP. Its full state is one JSON value in the table `rooms`. No program always runs: each request first does all that must have happened until now (`tick`).

## Privacy

- The server saves only the username, and the title, year, rating and heart of each film. All of this is public on Letterboxd.
- TMDB gets only a title and a year. Letterboxd gets only requests for public pages: the film list and the RSS feed of a player.
- [GoatCounter](https://www.goatcounter.com) counts the visits. It gets the address of the page that a phone opens, which can contain a room code, but no username or film.
- "Delete my data" removes the player, their library and the films that no other player has.
- Never commit a real Letterboxd export. `.gitignore` blocks ZIP files.

There are no passwords: a person can type any public username, and play as that player. Use the app only with friends.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. The fonts Zilla Slab and Londrina Solid have the SIL Open Font License.

The players and the films in the pictures are invented, with one exception: the poster of "Attack of the 50 Foot Woman" (1958) is in the public domain, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Attackofthe50ftwoman.jpg).
