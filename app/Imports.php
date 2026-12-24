<?php

namespace App;

use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The imports by username. The worker on the VM asks for one at a time, reads the public film pages, and sends the films back.
 * The library in the database is the saved copy: Letterboxd is asked only for a first import, or for a refresh.
 */
class Imports
{
    /** What the worker can report. The server adds: ratings (not enough), offline (no worker) and full (the queue). */
    public const ERRORS = ['not_found', 'empty', 'blocked', 'timeout', 'format'];

    public const REFRESH_HOURS = 24;

    private const QUEUE = 20;

    private const SILENT = 5;         // minutes without a sign of the worker

    private const BLOCKED = 30;       // minutes without a request after Letterboxd blocked one

    /** Puts a username in the queue. An import of the same username that is not finished stays as it is. */
    public function start(string $name): array
    {
        $this->expire();
        $row = $this->row($name);
        if ($row && in_array($row->state, ['queued', 'running'], true)) {
            return $this->view($name);
        }
        $error = match (true) {
            Cache::has('letterboxd-blocked') => 'blocked',
            ! Cache::has('worker-seen') => 'offline',
            DB::table('imports')->where('state', 'queued')->count() >= self::QUEUE => 'full',
            default => null,
        };
        if ($error) {
            return ['state' => 'failed', 'error' => $error];
        }
        DB::table('imports')->upsert([
            'key' => strtolower($name), 'name' => $name, 'state' => 'queued', 'error' => null, 'page' => 0, 'pages' => null,
            'films' => 0, 'rated' => 0, 'queued_at' => now(), 'started_at' => null, 'changed_at' => now(),
        ], 'key');

        return $this->view($name);
    }

    /** What a phone sees of an import, or null if there is none. */
    public function view(string $name): ?array
    {
        $this->expire();
        $row = $this->row($name);

        return $row ? [
            'state' => $row->state, 'error' => $row->error, 'page' => $row->page, 'pages' => $row->pages, 'films' => $row->films, 'rated' => $row->rated,
            'ahead' => $row->state === 'queued' ? DB::table('imports')->where('state', 'running')->orWhere(fn ($q) => $q->where('state', 'queued')->where('queued_at', '<', $row->queued_at))->count() : 0,
        ] : null;
    }

    /** The next username for the worker. One at a time: null also while an import is running. */
    public function next(): ?string
    {
        Cache::put('worker-seen', true, now()->addMinutes(self::SILENT));
        $this->expire();

        return DB::transaction(function () {
            $row = DB::table('imports')->where('state', 'queued')->orderBy('queued_at')->lockForUpdate()->first();
            if (! $row || DB::table('imports')->where('state', 'running')->exists()) {
                return null;
            }
            $this->change($row->key, ['state' => 'running', 'started_at' => now()]);

            return $row->name;
        });
    }

    /** @return bool false: this import is not running any more, and the worker must stop it */
    public function progress(string $name, int $page, ?int $pages, int $films): bool
    {
        Cache::put('worker-seen', true, now()->addMinutes(self::SILENT));

        return $this->running($name) && $this->change($name, compact('page', 'pages', 'films'));
    }

    public function fail(string $name, string $error): void
    {
        if ($error === 'blocked') {
            // No other request until later. The players who wait get the reason now.
            Cache::put('letterboxd-blocked', true, now()->addMinutes(self::BLOCKED));
            DB::table('imports')->where('state', 'queued')->update(['state' => 'failed', 'error' => 'blocked', 'changed_at' => now()]);
        }
        $this->running($name) && $this->change($name, ['state' => 'failed', 'error' => $error]);
    }

    /** @param  list<array{title: string, year: ?int, rating: ?int, rewatch: bool, heart: bool}>  $films */
    public function finish(string $name, array $films, Library $library): void
    {
        if (! $row = $this->running($name)) {
            return;   // too late, or the player deleted everything
        }
        $counts = ['films' => count($films), 'rated' => count(array_filter(array_column($films, 'rating')))];
        if ($counts['rated'] < Library::RATED_MINIMUM) {
            $this->change($name, ['state' => 'failed', 'error' => 'ratings'] + $counts);

            return;
        }
        $player = Player::firstOrCreate(['key' => $row->key], ['name' => $name])->refresh();
        $player->update(['name' => $name]);   // as Letterboxd writes it
        // The time of the start: the RSS update adds what the player did while the worker was reading.
        $library->replace($player, $films, CarbonImmutable::parse($row->started_at, 'UTC'));
        $this->change($name, ['state' => 'done'] + $counts);
    }

    public function forget(string $name): void
    {
        DB::table('imports')->where('key', strtolower($name))->delete();
    }

    private function row(string $name): ?object
    {
        return DB::table('imports')->where('key', strtolower($name))->first();
    }

    private function running(string $name): ?object
    {
        return DB::table('imports')->where('key', strtolower($name))->where('state', 'running')->first();
    }

    private function change(string $name, array $values): bool
    {
        return (bool) DB::table('imports')->where('key', strtolower($name))->update($values + ['changed_at' => now()]);
    }

    /** No cron job is necessary: each call first does what must have happened until now. */
    private function expire(): void
    {
        DB::table('imports')->where('changed_at', '<', now()->subHours(24))->delete();
        DB::table('imports')->where('state', 'running')->where('changed_at', '<', now()->subMinutes(self::SILENT))
            ->update(['state' => 'failed', 'error' => 'timeout', 'changed_at' => now()]);
        if (! Cache::has('worker-seen')) {
            DB::table('imports')->where('state', 'queued')->where('changed_at', '<', now()->subMinutes(self::SILENT))
                ->update(['state' => 'failed', 'error' => 'offline', 'changed_at' => now()]);
        }
    }
}
