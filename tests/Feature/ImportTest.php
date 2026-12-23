<?php

namespace Tests\Feature;

use App\Models\Player;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class ImportTest extends TestCase
{
    use RefreshDatabase;

    private function send(array $change = []): TestResponse
    {
        return $this->postJson('/api/import', $change + ['name' => 'Lea_Regarde', 'exported' => '2026-11-06T10:15:00Z', 'missing' => null, 'films' => self::invented()['lea_regarde']]);
    }

    public function test_a_full_import_saves_the_library_and_the_phone_remembers_the_player(): void
    {
        $films = self::invented()['lea_regarde'];
        $rated = count(array_filter($films, fn ($f) => $f[2]));
        $answer = $this->send()->assertOk()->assertCookie('player')->assertJsonPath('player.name', 'Lea_Regarde')->assertJsonPath('player.ready', true)
            ->assertJsonPath('player.films', count($films))->assertJsonPath('player.ratings', $rated);
        $cookie = $answer->getCookie('player');
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertGreaterThan(now()->addDays(399)->timestamp, $cookie->getExpiresTime());

        $player = Player::sole();
        $this->phone($player)->getJson('/api/me')->assertJsonPath('player.name', 'Lea_Regarde');
        $this->assertEqualsCanonicalizing($films, $this->phone($player)->getJson('/api/me/library')->assertOk()->json('films'));
        $this->assertContains(null, array_column($this->getJson('/api/me/library')->json('films'), 2), 'a film without a rating stays in the library');
    }

    public function test_the_username_is_sufficient_on_a_new_phone(): void
    {
        $this->send();
        $this->postJson('/api/login', ['name' => ' LEA_regarde '])->assertOk()->assertCookie('player')->assertJsonPath('player.name', 'Lea_Regarde');
        $this->postJson('/api/login', ['name' => 'nobody'])->assertNotFound()->assertCookieMissing('player');
        $this->postJson('/api/login', [])->assertUnprocessable();
    }

    public function test_a_new_zip_replaces_the_full_library(): void
    {
        $this->send();
        $new = array_map(fn ($i) => ["New film $i", 2020, 5, false, false], range(1, 25));
        $this->send(['name' => 'lea_regarde', 'films' => $new])->assertJsonPath('player.films', 25);
        $this->assertSame(1, Player::count());
        $this->assertEqualsCanonicalizing($new, $this->phone(Player::sole())->getJson('/api/me/library')->json('films'));
    }

    public function test_the_same_film_of_two_players_is_one_film(): void
    {
        $films = array_map(fn ($i) => ["Film No $i: É", 2020, 5, false, false], range(1, 20));
        $this->send(['films' => [...$films, ['film no 1 e', 2020, 1, false, false], ['Film No 1: É', 2021, 1, false, false], ['Film No 1: É', null, 1, false, false]]])->assertJsonPath('player.films', 22);
        $this->send(['name' => 'tomtom77', 'films' => array_map(fn ($f) => [strtr($f[0], ['É' => "E\u{301}"])] + $f, $films)]);
        $this->assertSame(22, DB::table('films')->count());
    }

    public function test_an_incomplete_file_does_not_make_a_player_ready(): void
    {
        $this->send(['missing' => 'diary', 'films' => []])->assertOk()->assertJsonPath('player.ready', false);
        $this->assertSame('diary', Player::sole()->missing);
        $this->send(['films' => array_slice(array_filter(self::invented()['lea_regarde'], fn ($f) => $f[2]), 0, 19)])->assertJsonPath('player.ready', false);
        $this->assertSame('ratings', Player::sole()->missing);
        $this->assertDatabaseCount('player_film', 0);

        $this->send();
        $this->send(['missing' => 'ratings', 'films' => []])->assertJsonPath('player.ready', true);   // the good library stays
    }

    public function test_wrong_data_is_refused(): void
    {
        foreach ([['name' => '<b>'], ['name' => 'a_name_that_is_too_long'], ['exported' => 'x'], ['missing' => 'all'], ['films' => 'x'], ['films' => [['A', 2000, 11, false, false]]],
            ['films' => [['A', 2000, 5, false]]], ['films' => [['', 2000, 5, false, false]]], ['films' => [['A', '2000', 5, false, false]]], ['films' => [['A', 2000, 5, 'x', false]]]] as $wrong) {
            $this->send($wrong)->assertUnprocessable();
        }
        $this->assertDatabaseCount('players', 0);
        $this->getJson('/api/me')->assertOk()->assertExactJson(['player' => null]);
        $this->getJson('/api/me/library')->assertUnauthorized();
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

    private function item(string $title, int $year, string $published, string $watched, string $rating = '', string $rewatch = 'No', string $like = 'No'): string
    {
        return "<item><title>x</title><pubDate>$published</pubDate><letterboxd:watchedDate>$watched</letterboxd:watchedDate><letterboxd:rewatch>$rewatch</letterboxd:rewatch>"
            .'<letterboxd:filmTitle>'.htmlspecialchars($title)."</letterboxd:filmTitle><letterboxd:filmYear>$year</letterboxd:filmYear>"
            .($rating ? "<letterboxd:memberRating>$rating</letterboxd:memberRating>" : '')."<letterboxd:memberLike>$like</letterboxd:memberLike><description>secret review</description></item>";
    }

    public function test_the_rss_update(): void
    {
        $base = array_map(fn ($i) => ["Old $i", 2000, 6, false, false], range(1, 20));
        $this->send(['films' => $base]);   // exported on 2026-11-06 at 10:15 UTC
        $player = Player::sole();
        Http::preventStrayRequests();
        Http::fake(['https://letterboxd.com/lea_regarde/rss/' => Http::response($this->feed(
            $this->item('New & good', 2026, 'Fri, 20 Nov 2026 11:00:00 +1300', '2026-11-19', '4.5', like: 'Yes'),
            $this->item('Not rated', 2025, 'Thu, 19 Nov 2026 11:00:00 +1300', '2026-11-18'),
            $this->item('Old 1', 2000, 'Wed, 18 Nov 2026 11:00:00 +1300', '2026-11-17', '1.0'),               // watched again after the export, new rating
            $this->item('Old 2', 2000, 'Tue, 17 Nov 2026 11:00:00 +1300', '2020-01-01', '2.0'),               // an old viewing that was added late
            $this->item('Old 3', 2000, 'Mon, 16 Nov 2026 11:00:00 +1300', '2020-01-01', rewatch: 'Yes'),      // no new rating: the old one stays
            $this->item('Twice', 2024, 'Sun, 15 Nov 2026 11:00:00 +1300', '2026-11-14', '5.0'),
            $this->item('Twice', 2024, 'Sat, 14 Nov 2026 11:00:00 +1300', '2026-11-13', '0.5'),
            $this->item('Old 4', 2000, 'Fri, 06 Nov 2026 23:14:00 +1300', '2026-11-06', '0.5', 'Yes', 'Yes'), // 10:14 UTC: before the export
        ))]);

        $expected = array_replace($base, [0 => ['Old 1', 2000, 2, true, false], 1 => ['Old 2', 2000, 4, false, false], 2 => ['Old 3', 2000, 6, true, false]]);
        $expected = [...$expected, ['New & good', 2026, 9, false, true], ['Not rated', 2025, null, false, false], ['Twice', 2024, 10, true, false]];
        $this->phone($player)->postJson('/api/me/update')->assertOk()->assertJsonPath('player.added', 3)->assertJsonPath('player.films', 23);
        $this->assertEqualsCanonicalizing($expected, $this->getJson('/api/me/library')->json('films'));

        $this->postJson('/api/me/update')->assertJsonPath('player.added', 0);
        $this->assertEqualsCanonicalizing($expected, $this->getJson('/api/me/library')->json('films'), 'the same feed two times gives the same library');
        Http::assertSentCount(2);
    }

    public function test_the_rss_update_when_letterboxd_does_not_answer(): void
    {
        $this->send();
        $player = Player::sole();
        Http::fakeSequence()->push('Not found', 404)->push('<html>', 200)->pushFailedConnection();
        foreach (range(1, 3) as $_) {
            $this->phone($player)->postJson('/api/me/update')->assertStatus(502);
        }
        $this->assertNull($player->refresh()->feed_at);
        $new = Player::create(['key' => 'new', 'name' => 'new']);
        $this->phone($new)->postJson('/api/me/update')->assertStatus(409);
    }
}
