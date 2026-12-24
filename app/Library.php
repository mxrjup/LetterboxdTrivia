<?php

namespace App;

use App\Models\Player;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Normalizer;

/** The films of the players in the database. Ratings are in half stars: 1 to 10. */
class Library
{
    public const RATED_MINIMUM = 20;

    /** Two entries are the same film when this key is the same. */
    public static function key(string $title, ?int $year): string
    {
        return md5(self::words($title).'|'.$year);
    }

    public static function words(string $title): string
    {
        $plain = preg_replace('/\p{Mn}+/u', '', Normalizer::normalize(mb_strtolower(trim($title)), Normalizer::FORM_KD));

        return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $plain)) ?: mb_strtolower(trim($title));
    }

    /**
     * A new import replaces the full library, and a new username becomes a player. The name is as Letterboxd writes it.
     *
     * @param  list<array{title: string, year: ?int, rating: ?int, heart: bool}>  $films
     */
    public function replace(string $name, array $films, CarbonImmutable $exported): Player
    {
        $byKey = [];
        foreach ($films as $film) {
            $byKey[self::key($film['title'], $film['year'])] ??= $film;
        }

        return $this->alone(function () use ($name, $byKey, $exported) {
            $ids = $this->filmIds($byKey);
            $player = Player::firstOrCreate(['key' => strtolower($name)], ['name' => $name])->refresh();
            DB::table('player_film')->where('player_id', $player->id)->delete();
            foreach (array_chunk($byKey, 500, true) as $chunk) {
                DB::table('player_film')->insert(array_map(fn ($key, $film) => [
                    'player_id' => $player->id,
                    'film_id' => $ids[$key],
                    'rating' => $film['rating'],
                    'heart' => $film['heart'],
                ], array_keys($chunk), $chunk));
            }
            $player->update([
                'name' => $name, 'exported_at' => $exported, 'feed_at' => null, 'version' => $player->version + 1,
            ]);

            return $player;
        });
    }

    /**
     * Adds the entries of the RSS feed that are newer than the import. The result is the same if the same feed is read twice.
     *
     * @param  list<array{title: string, year: ?int, rating: ?int, heart: bool, published: CarbonImmutable}>  $entries
     */
    public function addFeed(Player $player, array $entries): void
    {
        $byKey = [];
        foreach ($entries as $entry) {
            if ($entry['published'] > $player->exported_at) {
                $byKey[self::key($entry['title'], $entry['year'])][] = $entry;
            }
        }

        $this->alone(function () use ($player, $byKey) {
            $ids = $this->filmIds(array_map(fn ($list) => $list[0], $byKey));
            $known = DB::table('player_film')->where('player_id', $player->id)->whereIn('film_id', $ids)->get()->keyBy('film_id');
            foreach ($byKey as $key => $list) {
                usort($list, fn ($a, $b) => $a['published'] <=> $b['published']);
                $old = $known[$ids[$key]] ?? null;
                $ratings = array_filter(array_column($list, 'rating'));
                DB::table('player_film')->updateOrInsert(['player_id' => $player->id, 'film_id' => $ids[$key]], [
                    'rating' => end($ratings) ?: $old?->rating,
                    'heart' => $old?->heart || in_array(true, array_column($list, 'heart'), true),
                ]);
            }
            $player->update(['feed_at' => now(), 'version' => $player->version + 1]);
        });
    }

    /** Removes the player and the films that no other player has. */
    public function delete(Player $player): void
    {
        $this->alone(function () use ($player) {
            DB::table('player_film')->where('player_id', $player->id)->delete();
            $player->delete();
            DB::table('films')->whereNotIn('id', DB::table('player_film')->select('film_id'))->delete();
        });
    }

    /** The films of one player, for the player's own eyes only. */
    public function films(Player $player): array
    {
        return DB::table('player_film')->join('films', 'films.id', 'film_id')->where('player_id', $player->id)
            ->get(['title', 'year', 'rating', 'heart'])
            ->map(fn ($f) => [$f->title, $f->year, $f->rating, (bool) $f->heart])->all();
    }

    public function counts(Player $player): array
    {
        return (array) DB::table('player_film')->where('player_id', $player->id)
            ->selectRaw('count(*) as films, count(rating) as ratings, count(case when heart then 1 end) as hearts')->first();
    }

    /**
     * All films of a group, for the selection of the questions: film id => player id => what the player did.
     *
     * @return array<int, array<int, array{rating: ?int, heart: bool}>>
     */
    public function group(array $playerIds): array
    {
        $films = [];
        $rows = DB::table('player_film')->whereIn('player_id', $playerIds)->orderBy('film_id')->get();
        foreach ($rows as $row) {
            $films[$row->film_id][$row->player_id] = ['rating' => $row->rating, 'heart' => (bool) $row->heart];
        }

        return $films;
    }

    /** One change of the libraries at a time: two imports that add the same films can block each other in MariaDB. */
    private function alone(Closure $change): mixed
    {
        return Cache::lock('library', 30)->block(20, fn () => DB::transaction($change));
    }

    /** @return array<string, int> the id of each film; a new film is added */
    private function filmIds(array $byKey): array
    {
        $ids = [];
        foreach (array_chunk($byKey, 500, true) as $chunk) {
            DB::table('films')->insertOrIgnore(array_map(fn ($key, $film) => [
                'key' => $key, 'title' => mb_substr($film['title'], 0, 255), 'year' => $film['year'],
            ], array_keys($chunk), $chunk));
            $ids += DB::table('films')->whereIn('key', array_keys($chunk))->pluck('id', 'key')->all();
        }

        return $ids;
    }
}
