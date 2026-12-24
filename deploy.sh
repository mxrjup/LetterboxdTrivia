#!/usr/bin/env bash
# Installs the app on the web hosting, or updates it. Run it on the server, in SSH: bash deploy.sh
# The first time, it asks for the database and the TMDB key and writes them in .env, which never leaves the server.
set -euo pipefail

main() {
  cd "$(dirname "$0")"
  for v in 8.5 8.3 8.4; do [ -x "/opt/php$v/bin/php" ] && PATH="/opt/php$v/bin:$PATH"; done   # Infomaniak: the last one found is used, 8.4 first
  export PATH
  php -r 'exit(PHP_VERSION_ID < 80300 ? 1 : 0);' || { echo "PHP 8.3 or newer is necessary. This is $(php -r 'echo PHP_VERSION;')."; exit 1; }

  # First get the newest version, then start again with the newest version of this script.
  if [ "${1:-}" != updated ]; then git pull --ff-only --quiet; exec bash deploy.sh updated; fi

  if command -v composer > /dev/null; then composer=(composer); else
    [ -f composer.phar ] || curl -fsSL https://getcomposer.org/download/latest-stable/composer.phar -o composer.phar
    composer=(php composer.phar)
  fi
  "${composer[@]}" install --no-dev --optimize-autoloader --no-interaction --no-progress
  [ -f vendor/autoload.php ] || { echo "STOP: Composer did not install the libraries. Send the lines above to the developer."; exit 1; }
  [ -f .env ] || settings
  grep -q '^WORKER_KEY=.' .env || { echo "WORKER_KEY=\"$(php -r 'echo bin2hex(random_bytes(32));')\"" >> .env; echo 'New secret for the import worker. To read it: grep WORKER_KEY .env'; }
  php artisan migrate --force
  php artisan optimize --quiet      # saves the settings and routes in files, so that each request is fast
  echo
  read -rp "Your Letterboxd username, to test the RSS feed (Enter = no test): " username
  php artisan check "$username"
}

settings() {
  export DB_HOST DB_DATABASE DB_USERNAME DB_PASSWORD TMDB_API_KEY
  while true; do
    read -rp "Database server (for example abcd.myd.infomaniak.com): " DB_HOST
    read -rp "Database name: " DB_DATABASE
    read -rp "Database user: " DB_USERNAME
    read -rsp "Database password (it stays invisible): " DB_PASSWORD; echo
    php -r 'try { new PDO("mysql:host=".getenv("DB_HOST").";dbname=".getenv("DB_DATABASE"), getenv("DB_USERNAME"), getenv("DB_PASSWORD")); } catch (Throwable $e) { echo $e->getMessage(), "\n"; exit(1); }' && break
    echo "The database refused these values. Try again."
  done
  read -rsp "TMDB API key, v3 (it stays invisible): " TMDB_API_KEY; echo
  (umask 077; php -r '
    $values = ["APP_ENV" => "production", "APP_DEBUG" => "false", "APP_KEY" => "base64:".base64_encode(random_bytes(32)), "DB_CONNECTION" => "mariadb"];
    foreach (["DB_HOST", "DB_DATABASE", "DB_USERNAME", "DB_PASSWORD", "TMDB_API_KEY"] as $name) $values[$name] = trim(getenv($name));
    $values += ["CACHE_STORE" => "file", "SESSION_DRIVER" => "array", "QUEUE_CONNECTION" => "sync", "LOG_CHANNEL" => "daily", "LOG_LEVEL" => "warning"];
    foreach ($values as $name => $value) echo $name, "=\"", addcslashes($value, "\\\"\$"), "\"\n";
  ' > .env)
}

main "$@"; exit
