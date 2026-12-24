// Four phones in real browsers against the real app, with an invented TMDB, an invented Letterboxd feed and an invented import worker.
// The database is a new file, never the one in .env.
const fs = require('fs'), path = require('path');
const { defineConfig } = require('@playwright/test');
const APP = 8778, STUB = 8777, file = path.join(__dirname, 'database/phones.sqlite');
if (!process.env.TEST_WORKER_INDEX && !process.env.PHONES_DB) for (const f of [file, `${file}-journal`]) fs.rmSync(f, { force: true });

module.exports = defineConfig({
  testDir: 'tests/e2e', timeout: 150_000, workers: 3, fullyParallel: true, reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${APP}` },
  webServer: [
    { command: 'node tests/e2e/stub.js', port: STUB, env: { STUB, APP: `http://127.0.0.1:${APP}`, WORKER_KEY: 'invented' } },
    {
      command: `touch database/phones.sqlite && php artisan migrate --force && php artisan cache:clear && cd public && exec php -S 127.0.0.1:${APP} ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php`,
      url: `http://127.0.0.1:${APP}/api/me`, stdout: 'ignore', stderr: 'ignore',
      env: {
        APP_ENV: 'local', APP_KEY: 'base64:' + Buffer.alloc(32, 7).toString('base64'), APP_DEBUG: 'true', CACHE_STORE: 'file', SESSION_DRIVER: 'array', LOG_CHANNEL: 'daily',
        DB_CONNECTION: 'sqlite', DB_DATABASE: file, PHP_CLI_SERVER_WORKERS: '10', WORKER_KEY: 'invented',
        TMDB_API_KEY: 'invented', TMDB_URL: `http://127.0.0.1:${STUB}/3`, TMDB_IMAGES: `http://127.0.0.1:${STUB}/img`, LETTERBOXD_URL: `http://127.0.0.1:${STUB}`,
        ...(process.env.PHONES_DB ? JSON.parse(process.env.PHONES_DB) : {}),
      },
    },
  ],
});
