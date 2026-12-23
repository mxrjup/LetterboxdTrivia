<?php

namespace Tests\Feature;

use App\Tmdb;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** The poster rules. The real TMDB is never used. */
class TmdbTest extends TestCase
{
    use RefreshDatabase;

    private static function hit(int $id, string $title, string $date, ?string $original = null): array
    {
        return ['id' => $id, 'title' => $title, 'original_title' => $original ?? $title, 'release_date' => $date, 'poster_path' => "/$id.jpg"];
    }

    public function test_which_poster_matches(): void
    {
        $r = self::hit(...);
        $cases = [
            'same title and year' => ['/1.jpg', [$r(1, 'Heat', '1995-12-15'), $r(2, 'Heat Wave', '1995-01-01')]],
            'capitals, accents and punctuation do not count' => ['/1.jpg', [$r(1, 'HÉAT!', '1995-12-15')]],
            'one year earlier' => ['/1.jpg', [$r(1, 'Heat', '1994-12-31')]],
            'one year later' => ['/1.jpg', [$r(1, 'Heat', '1996-01-01')]],
            'two years later' => [null, [$r(1, 'Heat', '1997-01-01')]],
            'a different title' => [null, [$r(1, 'The Heat', '1995-01-01')]],
            'the same year is better than one year later' => ['/2.jpg', [$r(1, 'Heat', '1996-01-01'), $r(2, 'Heat', '1995-01-01')]],
            'two equal matches: no poster' => [null, [$r(1, 'Heat', '1995-01-01'), $r(2, 'Heat', '1995-06-01')]],
            'two equal matches, one with 10 times more votes' => ['/2.jpg', [['vote_count' => 13] + $r(1, 'Heat', '1995-01-01'), ['vote_count' => 130] + $r(2, 'Heat', '1995-06-01')]],
            'two equal matches, one with 9 times more votes' => [null, [['vote_count' => 90] + $r(1, 'Heat', '1995-01-01'), ['vote_count' => 10] + $r(2, 'Heat', '1995-06-01')]],
            'two equal matches that nobody knows' => [null, [['vote_count' => 9] + $r(1, 'Heat', '1995-01-01'), ['vote_count' => 0] + $r(2, 'Heat', '1995-06-01')]],
            'votes do not correct a wrong year' => ['/1.jpg', [['vote_count' => 0] + $r(1, 'Heat', '1995-01-01'), ['vote_count' => 9000] + $r(2, 'Heat', '2005-06-01')]],
            'one year earlier and one year later are equal' => [null, [$r(1, 'Heat', '1994-01-01'), $r(2, 'Heat', '1996-06-01')]],
            'the original title' => ['/1.jpg', [$r(1, 'Chaleur', '1995-01-01', 'Heat')]],
            'the title is better than the original title' => ['/2.jpg', [$r(1, 'Chaleur', '1995-01-01', 'Heat'), $r(2, 'Heat', '1995-01-01')]],
            'the same film two times in the list' => ['/1.jpg', [$r(1, 'Heat', '1995-01-01'), $r(1, 'Heat', '1995-01-01')]],
            'no date' => [null, [$r(1, 'Heat', '')]],
            'a match without a poster' => [null, [['poster_path' => null] + $r(1, 'Heat', '1995-01-01')]],
            'nothing' => [null, []],
        ];
        foreach ($cases as $name => [$expected, $results]) {
            $this->assertSame($expected, Tmdb::match('Heat', 1995, $results), $name);
        }
        $this->assertNull(Tmdb::match('Heat', null, [$r(1, 'Heat', '1995-01-01')]), 'a film without a year');
    }

    private function film(string $title, ?int $year = 1995): int
    {
        return DB::table('films')->insertGetId(['key' => md5($title), 'title' => $title, 'year' => $year]);
    }

    public function test_each_film_is_searched_once_and_only_with_title_and_year(): void
    {
        config(['services.tmdb.key' => 'secret-key']);
        $ids = [$this->film('Heat'), $this->film('Late'), $this->film('Unknown')];
        Http::preventStrayRequests();
        Http::fake(fn (Request $r) => Http::response(['results' => match (true) {
            $r['query'] === 'Heat' => [self::hit(1, 'Heat', '1995-01-01')],
            $r['query'] === 'Late' && ! isset($r['year']) => [self::hit(2, 'Late', '1996-01-01')],
            default => [],
        }]));

        $films = app(Tmdb::class)->films($ids);
        $this->assertSame(['https://image.tmdb.org/t/p/w500/1.jpg', 'https://image.tmdb.org/t/p/w500/2.jpg', null], array_map(fn ($id) => $films[$id]['poster'], $ids));
        Http::assertSentCount(5);
        Http::assertNotSent(fn (Request $r) => array_diff(array_keys($r->data()), ['api_key', 'query', 'year']) !== []);

        $this->assertSame($films, app(Tmdb::class)->films($ids));
        Http::assertSentCount(5);
    }

    public function test_the_game_continues_without_tmdb(): void
    {
        config(['services.tmdb.key' => 'secret-key']);
        $id = $this->film('Heat');
        Http::fakeSequence()->push('', 500)->pushFailedConnection()->push(['results' => [self::hit(1, 'Heat', '1995-01-01')]]);
        $this->assertNull(app(Tmdb::class)->films([$id])[$id]['poster']);
        $this->assertNull(app(Tmdb::class)->films([$id])[$id]['poster']);
        $this->assertStringEndsWith('/1.jpg', app(Tmdb::class)->films([$id])[$id]['poster'], 'it is searched again after an error');
        config(['services.tmdb.key' => null]);
        $this->assertNull(app(Tmdb::class)->films([$other = $this->film('Other')])[$other]['poster']);
    }
}
