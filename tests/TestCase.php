<?php

namespace Tests;

use App\Library;
use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** The four invented players: name => films as [title, year, rating, heart], as the worker sends them. */
    public static function invented(): array
    {
        $players = json_decode(file_get_contents(__DIR__.'/fixtures/players.json'), true);

        return array_combine(array_column($players, 'name'), array_map(
            fn ($p) => array_map(fn ($f) => [$f['title'], $f['year'], $f['rating'], $f['heart']], $p['films']), $players));
    }

    /** film => player id => what the player did. The ids are 1 to 4. */
    public static function inventedGroup(): array
    {
        $films = [];
        foreach (array_values(self::invented()) as $i => $list) {
            foreach ($list as [$title, $year, $rating, $heart]) {
                $films["$title|$year"][$i + 1] = compact('rating', 'heart');
            }
        }

        return array_combine(range(101, 100 + count($films)), $films);
    }

    /** @return list<Player> players with a complete import */
    protected function savedPlayers(int $count = 4): array
    {
        return array_map(function ($name, $films) {
            $player = app(Library::class)->replace($name, array_map(fn ($f) => array_combine(['title', 'year', 'rating', 'heart'], $f), $films), CarbonImmutable::parse('2026-11-06 10:15'));

            $player->update(['played_at' => now()]);   // no RSS update when they join

            return $player;
        }, array_slice(array_keys(self::invented()), 0, $count), array_slice(self::invented(), 0, $count));
    }

    /** The phone of this player: requests with the player's cookie. */
    protected function phone(Player $player): static
    {
        return $this->withCredentials()->withCookie('player', (string) $player->id);
    }
}
