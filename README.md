# Who rated this?

A film party game for 3 to 8 friends, each on their own phone or computer, in English or French. The questions come from the real Letterboxd data of the group: "Who gave this film half a star?"

Laravel (PHP) and MariaDB or SQLite. No build step, no queue, no WebSocket server: the phones ask the server for news about once per second.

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

## Put it online (Infomaniak web hosting, or any Apache with PHP and MariaDB)

1. In the [Manager](https://manager.infomaniak.com), open the hosting, and the site. Set PHP 8.4. Install the free SSL certificate (Let's Encrypt).
2. In "Databases", create a database and its user with all rights. Keep the server name (`....myd.infomaniak.com`), the database name, the user and the password.
3. In "FTP / SSH", open "Web SSH", and paste:

   ```sh
   cd ~/sites && git clone https://github.com/mxrjup/LetterboxdTrivia.git who-rated-this && bash who-rated-this/deploy.sh
   ```

   The script asks for the values of step 2 and for the TMDB key. It writes them in `.env` on the server, installs the app, and checks PHP, the database, TMDB and the Letterboxd feed.
4. In the advanced settings of the site, change its folder to `/sites/who-rated-this/public`. The site is online now. Never use the folder `who-rated-this` itself.

To update the app later, run `bash ~/sites/who-rated-this/deploy.sh` again. To run only the checks: `php artisan check USERNAME`. Errors are in `storage/logs/`. No cron job is necessary.

## Test

```sh
vendor/bin/phpunit        # server: questions, points, selection, rooms, posters, RSS, delete
npm install
npm run test:import       # the import of the ZIP file, and the French texts
npx playwright install chromium
npm run test:phones       # full games with phones and computers, in English and French, and the longest cases in 12 sizes
```

The tests use invented players and invented TMDB and Letterboxd servers.

## Where things are

| Part | Files |
|---|---|
| Import on the phone | `public/js/import.js` |
| Library, RSS, posters | `app/Library.php`, `app/Letterboxd.php`, `app/Tmdb.php` |
| Rules: questions and points, selection, live game | `app/Game/Question.php`, `Picker.php`, `Room.php` |
| Screens on a phone, and what each button does | `public/js/app.js`, `public/js/ui.js`, `public/css/app.css` |
| Screens on a computer (window of 900 x 500 or larger) | `public/js/wide.js`, `public/css/wide.css` |
| French texts | `public/js/lang.js` |

`Room.php` knows nothing about the database or HTTP. Its full state is one JSON value in the table `rooms`. No program always runs: each request first does all that must have happened until now (`tick`).

## Privacy

- The ZIP file stays on the phone. The server gets only the username, and the title, year, rating, rewatch flag and heart of each film.
- TMDB gets only a title and a year. Letterboxd gets only a request for the public RSS feed of a player.
- "Delete my data" removes the player, their library and the films that no other player has.
- Never commit a real export. `.gitignore` blocks ZIP files.

There are no passwords: a person who knows a username can log in as that player. Use the app only with friends.

This product uses the TMDB API but is not endorsed or certified by TMDB. The fonts Zilla Slab and Londrina Solid have the SIL Open Font License; fflate and Papa Parse have the MIT License.
