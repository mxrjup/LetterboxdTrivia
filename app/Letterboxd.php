<?php

namespace App;

use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/** The public RSS feed of a player. It is the only thing that the app requests from Letterboxd. */
class Letterboxd
{
    /** @return ?list<array{title: string, year: ?int, rating: ?int, rewatch: bool, heart: bool, watched: ?string, published: CarbonImmutable}> null: no answer */
    public function feed(string $username): ?array
    {
        try {
            $answer = Http::connectTimeout(4)->timeout(10)->withUserAgent('WhoRatedThis/1.0 (RSS reader)')
                ->get(config('services.letterboxd.url').'/'.strtolower($username).'/rss/');

            if (! $answer->ok()) {
                Log::warning("Letterboxd answered {$answer->status()}");
            }

            return $answer->ok() ? self::parse($answer->body()) : null;
        } catch (ConnectionException $e) {
            Log::warning('Letterboxd did not answer: '.preg_replace('~ for https?://\S+~', '', $e->getMessage()));

            return null;
        }
    }

    public static function parse(string $xml): ?array
    {
        $old = libxml_use_internal_errors(true);
        $rss = simplexml_load_string($xml, options: LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($old);
        if (! $rss || ! isset($rss->channel)) {
            return null;
        }

        $entries = [];
        foreach ($rss->channel->item as $item) {
            $film = $item->children('letterboxd', true);
            $title = trim((string) $film->filmTitle);
            if ($title === '') {
                continue;   // a list, not a film
            }
            try {
                $published = CarbonImmutable::parse((string) $item->pubDate)->utc();
            } catch (Throwable) {
                continue;
            }
            $rating = (int) round((float) $film->memberRating * 2);
            $watched = (string) $film->watchedDate;
            $entries[] = [
                'title' => $title,
                'year' => (int) $film->filmYear ?: null,
                'rating' => $rating >= 1 && $rating <= 10 ? $rating : null,
                'rewatch' => (string) $film->rewatch === 'Yes',
                'heart' => (string) $film->memberLike === 'Yes',
                'watched' => preg_match('/^\d{4}-\d\d-\d\d$/D', $watched) ? $watched : null,
                'published' => $published,
            ];
        }

        return $entries;
    }
}
