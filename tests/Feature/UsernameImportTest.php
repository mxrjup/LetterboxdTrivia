<?php

namespace Tests\Feature;

use App\Models\Player;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class UsernameImportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.worker.key' => 'key']);
        $this->freezeSecond();
    }

    private function worker(string $path, array $data = [], string $key = 'key'): TestResponse
    {
        return $this->withHeader('Authorization', "Bearer $key")->postJson("/api/worker/$path", $data);
    }

    private function ask(string $name): TestResponse
    {
        return $this->postJson('/api/imports', ['name' => $name]);
    }

    /** 25 rated films, one of them without a rating, one with a heart. */
    private static function films(int $rated = 25): array
    {
        return [['Not rated', 2020, null, false], ...array_map(fn ($i) => ["Film $i (extended)", 2000 + $i, 1 + $i % 10, $i === 1], range(1, $rated))];
    }

    public function test_from_the_username_to_the_library(): void
    {
        $this->worker('next')->assertNoContent();
        $this->ask('LEA_regarde')->assertOk()->assertJson(['state' => 'queued', 'ahead' => 0]);
        $this->ask('lea_REGARDE')->assertJson(['state' => 'queued']);
        $this->assertSame(1, DB::table('imports')->count(), 'the same username is one import');

        $this->worker('next')->assertExactJson(['name' => 'LEA_regarde']);
        $started = now()->toImmutable();
        $this->travel(30)->seconds();
        $this->worker('imports/LEA_regarde', ['state' => 'running', 'page' => 1, 'pages' => 5, 'count' => 72])->assertExactJson(['continue' => true]);
        $this->getJson('/api/imports/lea_regarde')->assertJson(['state' => 'running', 'page' => 1, 'pages' => 5, 'films' => 72]);
        $this->postJson('/api/login', ['name' => 'lea_regarde'])->assertNotFound();

        $this->worker('imports/LEA_regarde', ['state' => 'done', 'name' => 'Lea_Regarde', 'films' => self::films()])->assertOk();
        $this->getJson('/api/imports/lea_regarde')->assertExactJson(['state' => 'done', 'name' => 'Lea_Regarde', 'films' => 26, 'ratings' => 25, 'hearts' => 1]);
        $this->postJson('/api/login', ['name' => 'lea_regarde'])->assertOk()->assertJsonPath('player.name', 'Lea_Regarde');
        $player = Player::sole();
        $this->assertTrue($started->equalTo($player->exported_at), 'the RSS update starts at the start of the import');
        $films = $this->phone($player)->getJson('/api/me/library')->json('films');
        $this->assertContains(['Not rated', 2020, null, false], $films);
        $this->assertContains(['Film 1 (extended)', 2001, 2, true], $films);

        $this->ask('lea_regarde')->assertJson(['state' => 'done', 'films' => 26]);
        $this->worker('next')->assertNoContent();   // a known player is never read again only to log in
    }

    public function test_a_refresh_is_possible_after_24_hours(): void
    {
        [$lea] = $this->savedPlayers(1);
        $lea->update(['exported_at' => now()]);
        $this->worker('next');
        $this->postJson('/api/me/import')->assertUnauthorized();
        $this->phone($lea)->postJson('/api/me/import')->assertConflict();
        $this->travel(25)->hours();
        $this->worker('next');
        $this->phone($lea)->postJson('/api/me/import')->assertJson(['state' => 'queued']);
        $this->getJson('/api/imports/lea_regarde')->assertJson(['state' => 'queued']);   // the saved library is not the answer now
        $this->worker('next')->assertExactJson(['name' => 'lea_regarde']);
        $this->worker('imports/lea_regarde', ['state' => 'done', 'name' => 'lea_regarde', 'films' => self::films()]);
        $this->phone($lea)->getJson('/api/me')->assertJsonPath('player.films', 26)->assertJsonPath('player.refreshAt', now()->addDay()->getTimestampMs());
    }

    public function test_one_import_at_a_time_in_the_correct_order(): void
    {
        $this->worker('next');
        $this->ask('first');
        $this->travel(1)->seconds();
        $this->ask('second')->assertJson(['ahead' => 1]);
        $this->worker('next')->assertExactJson(['name' => 'first']);
        $this->worker('next')->assertNoContent();
        $this->getJson('/api/imports/second')->assertJson(['state' => 'queued', 'ahead' => 1]);
        $this->worker('imports/first', ['state' => 'failed', 'error' => 'not_found']);
        $this->getJson('/api/imports/first')->assertJson(['state' => 'failed', 'error' => 'not_found']);
        $this->worker('next')->assertExactJson(['name' => 'second']);
        $this->ask('first')->assertJson(['state' => 'queued']);   // a failed import can start again
    }

    public function test_a_blocked_request_stops_all_imports_for_some_time(): void
    {
        $this->worker('next');
        foreach (['first', 'second'] as $name) {
            $this->ask($name);
        }
        $this->worker('next');
        $this->worker('imports/first', ['state' => 'failed', 'error' => 'blocked']);
        $this->getJson('/api/imports/second')->assertJson(['state' => 'failed', 'error' => 'blocked']);
        $this->ask('third')->assertExactJson(['state' => 'failed', 'error' => 'blocked']);
        $this->worker('next')->assertNoContent();
        $this->travel(4)->minutes();
        $this->ask('third')->assertJson(['error' => 'blocked']);
        $this->travel(2)->minutes();
        $this->worker('next');
        $this->ask('third')->assertJson(['state' => 'queued']);
    }

    public function test_the_worker_disappears(): void
    {
        $this->ask('early')->assertExactJson(['state' => 'failed', 'error' => 'offline']);
        $this->worker('next');
        $this->ask('first');
        $this->ask('second');
        $this->worker('next');
        $this->travel(6)->minutes();
        $this->getJson('/api/imports/first')->assertJson(['state' => 'failed', 'error' => 'timeout']);
        $this->getJson('/api/imports/second')->assertJson(['state' => 'failed', 'error' => 'offline']);
        // The worker comes back with an old import: it is too late, and it must stop.
        $this->worker('imports/first', ['state' => 'running', 'page' => 2, 'pages' => 5, 'count' => 144])->assertExactJson(['continue' => false]);
        $this->worker('imports/first', ['state' => 'done', 'name' => 'first', 'films' => self::films()]);
        $this->assertSame(0, Player::count());
        $this->travel(25)->hours();
        $this->getJson('/api/imports/first')->assertNotFound();
        $this->assertSame(0, DB::table('imports')->count(), 'a username does not stay on the server');
    }

    public function test_not_enough_ratings_saves_nothing(): void
    {
        $this->worker('next');
        $this->ask('first');
        $this->worker('next');
        $this->worker('imports/first', ['state' => 'done', 'name' => 'first', 'films' => self::films(19)]);
        $this->getJson('/api/imports/first')->assertJson(['state' => 'failed', 'error' => 'ratings', 'rated' => 19]);
        $this->assertSame(0, Player::count());
    }

    public function test_the_file_is_the_second_way(): void
    {
        $file = ['name' => 'First', 'exported' => now()->subDays(2)->toIso8601String(), 'films' => self::films()];
        $this->ask('first')->assertJson(['error' => 'offline']);
        foreach ([['films' => self::films(19)], ['films' => [['A', 2000, 11, false]]], ['name' => '../x'], ['exported' => 'x']] as $wrong) {
            $this->postJson('/api/import', $wrong + $file)->assertUnprocessable();
        }
        $this->assertSame(0, Player::count());

        $this->postJson('/api/import', $file)->assertOk()->assertCookie('player')->assertJsonPath('player.name', 'First')->assertJsonPath('player.films', 26);
        $this->assertTrue(Player::sole()->exported_at->equalTo(now()->subDays(2)), 'the RSS update adds what is newer than the file');
        $this->ask('first')->assertJson(['state' => 'done', 'films' => 26]);
        $this->postJson('/api/import', ['exported' => now()->addYear()->toIso8601String(), 'films' => self::films(30)] + $file)->assertJsonPath('player.films', 31);
        $this->assertTrue(Player::sole()->exported_at->equalTo(now()));
    }

    public function test_a_full_queue(): void
    {
        $this->worker('next');
        DB::table('imports')->insert(array_map(fn ($i) => ['key' => "p$i", 'name' => "p$i", 'state' => 'queued', 'queued_at' => now(), 'changed_at' => now()], range(1, 20)));
        $this->ask('one_more')->assertExactJson(['state' => 'failed', 'error' => 'full']);
    }

    public function test_wrong_data_and_wrong_keys_are_refused(): void
    {
        foreach (['', 'a', 'https://letterboxd.com/x', '../films', 'a_name_that_is_too_long', 'le a'] as $name) {
            $this->ask($name)->assertUnprocessable();
        }
        $this->worker('next', key: 'wrong')->assertForbidden();
        config(['services.worker.key' => null]);
        $this->worker('next', key: '')->assertForbidden();
        config(['services.worker.key' => 'key']);
        $this->worker('next');
        $this->ask('first');
        $this->worker('next');
        foreach ([['state' => 'x'], ['state' => 'failed', 'error' => 'x'], ['state' => 'done', 'name' => 'other', 'films' => self::films()],
            ['state' => 'done', 'name' => 'first', 'films' => [['A', 2000, 11, false]]], ['state' => 'done', 'name' => 'first', 'films' => [['A', 2000, 5]]]] as $wrong) {
            $this->worker('imports/first', $wrong)->assertUnprocessable();
        }
        $this->getJson('/api/imports/first')->assertJson(['state' => 'running']);
    }

    public function test_delete_my_data_also_removes_the_import(): void
    {
        [$lea] = $this->savedPlayers(1);
        $this->worker('next');
        $this->phone($lea)->postJson('/api/me/import')->assertOk();
        $this->phone($lea)->deleteJson('/api/me')->assertOk();
        $this->assertSame(0, DB::table('imports')->count());
    }
}
