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

    /** Two entries are the same film when this key is the same. public/js/import.js has the same rule. */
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
     * A new ZIP replaces the full library.
     *
     * @param  list<array{title: string, year: ?int, rating: ?int, rewatch: bool, heart: bool}>  $films
     */
    public function replace(Player $player, array $films, CarbonImmutable $exported): void
    {
        $byKey = [];
        foreach ($films as $film) {
            $byKey[self::key($film['title'], $film['year'])] ??= $film;
        }

        $this->alone(function () use ($player, $byKey, $exported) {
            $ids = $this->filmIds($byKey);
            DB::table('player_film')->where('player_id', $player->id)->delete();
            foreach (array_chunk($byKey, 500, true) as $chunk) {
                DB::table('player_film')->insert(array_map(fn ($key, $film) => [
                    'player_id' => $player->id,
                    'film_id' => $ids[$key],
                    'rating' => $film['rating'],
                    'rewatch' => $film['rewatch'],
                    'heart' => $film['heart'],
                    'seen_on' => $exported->toDateString(),
                ], array_keys($chunk), $chunk));
            }
            $player->update([
                'ready' => true, 'missing' => null, 'exported_at' => $exported,
                'feed_at' => null, 'added' => null, 'version' => $player->version + 1,
            ]);
        });
    }

    /**
     * Adds the entries of the RSS feed that are newer than the export. The result is the same if the same feed is read twice.
     *
     * @param  list<array{title: string, year: ?int, rating: ?int, rewatch: bool, heart: bool, watched: ?string, published: CarbonImmutable}>  $entries
     */
    public function addFeed(Player $player, array $entries): int
    {
        $byKey = [];
        foreach ($entries as $entry) {
            if ($entry['published'] > $player->exported_at) {
                $byKey[self::key($entry['title'], $entry['year'])][] = $entry;
            }
        }

        return $this->alone(function () use ($player, $byKey) {
            $ids = $this->filmIds(array_map(fn ($list) => $list[0], $byKey));
            $known = DB::table('player_film')->where('player_id', $player->id)->whereIn('film_id', $ids)->get()->keyBy('film_id');
            $added = 0;
            foreach ($byKey as $key => $list) {
                usort($list, fn ($a, $b) => $a['published'] <=> $b['published']);
                $days = array_filter(array_column($list, 'watched'));
                $old = $known[$ids[$key]] ?? null;
                $seenOn = $old->seen_on ?? min($days ?: [$list[0]['published']->toDateString()]);
                $ratings = array_filter(array_column($list, 'rating'));
                $added += $old ? 0 : 1;
                DB::table('player_film')->updateOrInsert(['player_id' => $player->id, 'film_id' => $ids[$key]], [
                    'rating' => end($ratings) ?: $old?->rating,
                    // Watched again: Letterboxd says so, or two entries, or a day after the first time that we know.
                    'rewatch' => $old?->rewatch || in_array(true, array_column($list, 'rewatch'), true) || count($days) > 1 || max([...$days, '']) > $seenOn,
                    'heart' => $old?->heart || in_array(true, array_column($list, 'heart'), true),
                    'seen_on' => $seenOn,
                ]);
            }
            $player->update(['feed_at' => now(), 'added' => $added, 'version' => $player->version + 1]);

            return $added;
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
            ->get(['title', 'year', 'rating', 'rewatch', 'heart'])
            ->map(fn ($f) => [$f->title, $f->year, $f->rating, (bool) $f->rewatch, (bool) $f->heart])->all();
    }

    public function counts(Player $player): array
    {
        return (array) DB::table('player_film')->where('player_id', $player->id)
            ->selectRaw('count(*) as films, count(rating) as ratings, coalesce(sum(rewatch), 0) as rewatches')->first();
    }

    /**
     * All films of a group, for the selection of the questions: film id => player id => what the player did.
     *
     * @return array<int, array<int, array{rating: ?int, rewatch: bool, heart: bool}>>
     */
    public function group(array $playerIds): array
    {
        $films = [];
        $rows = DB::table('player_film')->whereIn('player_id', $playerIds)->orderBy('film_id')->get();
        foreach ($rows as $row) {
            $films[$row->film_id][$row->player_id] = ['rating' => $row->rating, 'rewatch' => (bool) $row->rewatch, 'heart' => (bool) $row->heart];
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
