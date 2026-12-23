<?php

namespace App;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/** Finds the posters. TMDB gets only the title and the year of a film. */
class Tmdb
{
    /**
     * Searches the films that were never searched, and saves the result. If TMDB does not answer, nothing is saved.
     *
     * @param  list<int>  $filmIds
     * @return array<int, array{id: int, title: string, year: ?int, poster: ?string}>
     */
    public function films(array $filmIds): array
    {
        $films = DB::table('films')->whereIn('id', $filmIds)->get()->keyBy('id');
        if (config('services.tmdb.key')) {
            $new = $films->whereNull('poster_at')->all();
            // Most films are found with the exact year. The second search finds a film that TMDB has one year earlier or later.
            foreach ([true, false] as $withYear) {
                $new = $this->search($new, $withYear);
            }
        }

        return $films->map(fn ($f) => [
            'id' => $f->id, 'title' => $f->title, 'year' => $f->year,
            'poster' => $f->poster ? config('services.tmdb.images').$f->poster : null,
        ])->all();
    }

    /** For the check of the server: is the key correct, and does TMDB answer? */
    public function answers(): bool
    {
        return Http::connectTimeout(4)->timeout(8)->get(config('services.tmdb.url').'/configuration', ['api_key' => config('services.tmdb.key')])->ok();
    }

    /** @return array the films without a result, for a next search */
    private function search(array $films, bool $withYear): array
    {
        if (! $films) {
            return [];
        }
        $answers = Http::pool(fn ($pool) => array_map(fn ($film) => $pool->as((string) $film->id)
            ->acceptJson()->connectTimeout(2)->timeout(4)
            ->get(config('services.tmdb.url').'/search/movie', array_filter([
                'api_key' => config('services.tmdb.key'), 'query' => $film->title, 'year' => $withYear ? $film->year : null,
            ])), $films));

        $again = [];
        foreach ($films as $film) {
            $answer = $answers[$film->id] ?? null;
            if (! $answer instanceof Response || ! $answer->ok()) {
                continue;   // no answer: search again in the next game
            }
            $film->poster = self::match($film->title, $film->year, $answer->json('results') ?? [], $sure);
            if (! $sure && $withYear) {
                $again[$film->id] = $film;
            } else {
                DB::table('films')->where('id', $film->id)->update(['poster' => $film->poster, 'poster_at' => now()]);
            }
        }

        return $again;
    }

    /**
     * The title must match and the year must be the same or differ by one. A wrong poster is worse than no poster:
     * if two films match equally well, there is no poster, unless one has at least 10 times more votes (decision of Marius).
     *
     * @param  ?bool  $found  true if a film matches, also if there is no poster for it
     */
    public static function match(string $title, ?int $year, array $results, ?bool &$found = null): ?string
    {
        $best = [];
        foreach ($results as $film) {
            $filmYear = (int) substr($film['release_date'] ?? '', 0, 4);
            $names = array_map(Library::words(...), array_filter([$film['title'] ?? '', $film['original_title'] ?? '']));
            $name = array_search(Library::words($title), $names, true);
            if ($year && $filmYear && $name !== false && abs($filmYear - $year) <= 1) {
                // The same year is better than a different one, and the title is better than the original title.
                $best[abs($filmYear - $year) * 2 + ($name === 0 ? 0 : 1)][$film['id']] = [$film['vote_count'] ?? 0, $film['poster_path'] ?? null];
            }
        }
        $found = (bool) $best;
        ksort($best);
        $first = reset($best) ?: [];
        rsort($first);

        return count($first) === 1 || $first && $first[0][0] >= 10 * max(1, $first[1][0]) ? $first[0][1] : null;
    }
}
