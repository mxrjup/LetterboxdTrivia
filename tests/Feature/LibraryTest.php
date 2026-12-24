<?php

namespace Tests\Feature;

use App\Letterboxd;
use App\Library;
use App\Models\Player;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class LibraryTest extends TestCase
{
    use RefreshDatabase;

    private function save(string $name, array $films): Player
    {
        return app(Library::class)->replace($name, array_map(fn ($f) => array_combine(['title', 'year', 'rating', 'heart'], $f), $films), now()->parse('2026-11-06 10:15')->toImmutable());
    }

    public function test_the_username_is_sufficient_on_a_new_phone(): void
    {
        $films = self::invented()['lea_regarde'];
        $player = $this->save('Lea_Regarde', $films);
        $answer = $this->postJson('/api/login', ['name' => ' LEA_regarde '])->assertOk()->assertCookie('player')->assertJsonPath('player.name', 'Lea_Regarde')
            ->assertJsonPath('player.films', count($films))->assertJsonPath('player.ratings', count(array_filter($films, fn ($f) => $f[2])));
        $cookie = $answer->getCookie('player');
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertGreaterThan(now()->addDays(399)->timestamp, $cookie->getExpiresTime());
        $this->assertEqualsCanonicalizing($films, $this->phone($player)->getJson('/api/me/library')->assertOk()->json('films'));
        $this->assertContains(null, array_column($this->getJson('/api/me/library')->json('films'), 2), 'a film without a rating stays in the library');
    }

    public function test_a_name_without_a_library_gets_nothing(): void
    {
        $this->postJson('/api/login', ['name' => 'nobody'])->assertNotFound()->assertCookieMissing('player');
        $this->postJson('/api/login', [])->assertUnprocessable();
        $this->getJson('/api/me')->assertOk()->assertExactJson(['player' => null]);
        $this->getJson('/api/me/library')->assertUnauthorized();
    }

    public function test_a_new_import_replaces_the_full_library(): void
    {
        $this->save('lea_regarde', self::invented()['lea_regarde']);
        $new = array_map(fn ($i) => ["New film $i", 2020, 5, false], range(1, 25));
        $player = $this->save('lea_regarde', $new);
        $this->assertSame(1, Player::count());
        $this->assertEqualsCanonicalizing($new, $this->phone($player)->getJson('/api/me/library')->json('films'));
    }

    public function test_the_same_film_of_two_players_is_one_film(): void
    {
        $films = array_map(fn ($i) => ["Film No $i: É", 2020, 5, false], range(1, 20));
        $lea = $this->save('lea_regarde', [...$films, ['film no 1 e', 2020, 1, false], ['Film No 1: É', 2021, 1, false], ['Film No 1: É', null, 1, false]]);
        $this->phone($lea)->getJson('/api/me')->assertJsonPath('player.films', 22);
        $this->save('tomtom77', array_map(fn ($f) => [strtr($f[0], ['É' => "E\u{301}"])] + $f, $films));
        $this->assertSame(22, DB::table('films')->count());
    }

    public function test_delete_my_data_removes_all_data_of_the_player(): void
    {
        [$lea, $tom] = $this->savedPlayers(2);
        $code = $this->phone($lea)->postJson('/api/rooms')->json('code');
        $this->phone($tom)->postJson("/api/rooms/$code/join")->assertOk();

        $this->phone($lea)->deleteJson('/api/me')->assertOk()->assertCookieExpired('player');

        $this->assertSame(['tomtom77'], Player::pluck('name')->all());
        $this->assertDatabaseMissing('player_film', ['player_id' => $lea->id]);
        $this->assertSame(count(self::invented()['tomtom77']), DB::table('films')->count(), 'films that only this player had');
        foreach (['players', 'films', 'player_film', 'rooms'] as $table) {
            $this->assertStringNotContainsStringIgnoringCase('lea_regarde', DB::table($table)->get()->toJson());
        }
        $this->phone($lea)->getJson('/api/me')->assertExactJson(['player' => null]);
        $this->phone($tom)->getJson("/api/rooms/$code")->assertJsonPath('host', $tom->id)->assertJsonCount(1, 'players');
    }

    private function feed(string ...$items): string
    {
        return '<?xml version="1.0" encoding="utf-8"?><rss version="2.0" xmlns:letterboxd="https://letterboxd.com"><channel>'.implode('', $items)
            .'<item><title>A list</title><pubDate>Fri, 18 Dec 2026 10:00:00 +1300</pubDate></item></channel></rss>';
    }

    private function item(string $title, int $year, string $published, string $rating = '', string $like = 'No'): string
    {
        return "<item><title>x</title><pubDate>$published</pubDate>"
            .'<letterboxd:filmTitle>'.htmlspecialchars($title)."</letterboxd:filmTitle><letterboxd:filmYear>$year</letterboxd:filmYear>"
            .($rating ? "<letterboxd:memberRating>$rating</letterboxd:memberRating>" : '')."<letterboxd:memberLike>$like</letterboxd:memberLike><description>secret review</description></item>";
    }

    public function test_the_rss_update(): void
    {
        $base = array_map(fn ($i) => ["Old $i", 2000, 6, false], range(1, 20));
        $player = $this->save('lea_regarde', $base);   // read on 2026-11-06 at 10:15 UTC
        Http::preventStrayRequests();
        Http::fake(['https://letterboxd.com/lea_regarde/rss/' => Http::response($this->feed(
            $this->item('New & good', 2026, 'Fri, 20 Nov 2026 11:00:00 +1300', '4.5', 'Yes'),
            $this->item('Not rated', 2025, 'Thu, 19 Nov 2026 11:00:00 +1300'),
            $this->item('Old 1', 2000, 'Wed, 18 Nov 2026 11:00:00 +1300', '1.0'),        // a new rating
            $this->item('Old 3', 2000, 'Mon, 16 Nov 2026 11:00:00 +1300', like: 'Yes'),  // no new rating: the old one stays
            $this->item('Twice', 2024, 'Sun, 15 Nov 2026 11:00:00 +1300', '5.0'),
            $this->item('Twice', 2024, 'Sat, 14 Nov 2026 11:00:00 +1300', '0.5'),
            $this->item('Old 4', 2000, 'Fri, 06 Nov 2026 23:14:00 +1300', '0.5', 'Yes'), // 10:14 UTC: before the import
        ))]);

        $expected = array_replace($base, [0 => ['Old 1', 2000, 2, false], 2 => ['Old 3', 2000, 6, true]]);
        $expected = [...$expected, ['New & good', 2026, 9, true], ['Not rated', 2025, null, false], ['Twice', 2024, 10, false]];
        foreach (['the new entries', 'the same feed two times gives the same library'] as $message) {
            app(Library::class)->addFeed($player, app(Letterboxd::class)->feed('LEA_regarde'));
            $this->assertEqualsCanonicalizing($expected, $this->phone($player)->getJson('/api/me/library')->json('films'), $message);
        }
    }

    public function test_letterboxd_does_not_answer(): void
    {
        Http::fakeSequence()->push('Not found', 404)->push('<html>', 200)->pushFailedConnection();
        foreach (range(1, 3) as $_) {
            $this->assertNull(app(Letterboxd::class)->feed('lea_regarde'));
        }
    }
}
