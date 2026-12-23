<?php

use App\Letterboxd;
use App\Tmdb;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

// Says if this server can run the game. deploy.sh runs it at the end.
Artisan::command('check {username? : a Letterboxd username, to test the RSS feed}', function (Letterboxd $letterboxd, Tmdb $tmdb) {
    $checks = [
        'PHP '.PHP_VERSION => fn () => PHP_VERSION_ID >= 80300 && extension_loaded('intl') && extension_loaded('mbstring') && extension_loaded('simplexml'),
        'Folder storage/ can be written' => fn () => is_writable(storage_path('logs')) && is_writable(storage_path('framework/cache/data')),
        'Database' => fn () => DB::table('players')->count() >= 0,
        'TMDB posters' => fn () => $tmdb->answers(),
    ];
    if ($name = $this->argument('username')) {
        $checks['Letterboxd RSS feed'] = fn () => count($letterboxd->feed($name) ?? throw new Exception('no answer, or no player with this name. The reason is in storage/logs/')) > 0;
    }
    $bad = 0;
    foreach ($checks as $name => $check) {
        try {
            $ok = $check();
            $why = '';
        } catch (Throwable $e) {
            $ok = false;
            $why = ': '.$e->getMessage();
        }
        $bad += $ok ? 0 : 1;
        $this->line(($ok ? '<info>  OK   </info> ' : '<error> FAIL </error> ').$name.$why);
    }

    return $bad ? 1 : 0;
})->purpose('Checks PHP, the database, TMDB and Letterboxd');
