<?php

namespace Tests\Feature;

use App\Game\Question;
use App\Library;
use App\Models\Player;
use App\RoomStore;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Four phones and the real server, with a clock that the test moves. */
class GameTest extends TestCase
{
    use RefreshDatabase;

    /** @var list<Player> */
    private array $players;

    private string $code;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->startOfSecond());
        $this->players = $this->savedPlayers();
        $this->code = $this->phone($this->players[0])->postJson('/api/rooms')->assertOk()->json('code');
        foreach (array_slice($this->players, 1) as $player) {
            $this->phone($player)->postJson('/api/rooms/'.strtolower($this->code).'/join')->assertOk();
        }
    }

    private function look(Player $player): TestResponse
    {
        return $this->phone($player)->getJson("/api/rooms/$this->code");
    }

    private function act(Player $player, string $action, array $data = []): TestResponse
    {
        return $this->phone($player)->postJson("/api/rooms/$this->code/$action", $data);
    }

    private function wait(int $seconds): void
    {
        for ($i = 0; $i < $seconds; $i++) {
            $this->travel(1)->seconds();
            foreach ($this->players as $player) {
                $this->look($player);
            }
        }
    }

    private function state(): array
    {
        return app(RoomStore::class)->read($this->code)->s;
    }

    private function start(int $count = 10): void
    {
        $this->act($this->players[0], 'count', ['count' => $count]);
        $this->act($this->players[0], 'start')->assertOk()->assertJsonPath('starting', true);
        $this->wait(2);
    }

    public function test_the_lobby(): void
    {
        [$host, $guest] = $this->players;
        $this->assertMatchesRegularExpression('/^[A-Z]{6}$/', $this->code);
        $this->look($host)->assertJsonPath('screen', 'lobby')->assertJsonCount(4, 'players')->assertJsonPath('possible', 20)->assertJsonPath('host', $host->id);
        $this->look($guest)->assertJsonMissingPath('possible');

        $this->act($guest, 'count', ['count' => 20])->assertJsonPath('count', 10);
        $this->act($guest, 'start')->assertJsonMissingPath('starting');
        $this->act($host, 'count', ['count' => 15])->assertJsonPath('count', 15);
        $this->look($guest)->assertJsonPath('count', 15);

        $heads = array_column($this->look($host)->json('players'), 'head');
        $free = current(array_diff(range(0, 7), $heads));
        $this->assertSame($heads[1], $this->act($guest, 'head', ['head' => $heads[0]])->json('players.1.head'));
        $this->assertSame($free, $this->act($guest, 'head', ['head' => $free])->json('players.1.head'));

        $this->act($guest, 'leave')->assertJsonPath('left', true);
        $this->look($guest)->assertStatus(410);
        $this->look($host)->assertJsonCount(3, 'players');
        $this->phone($guest)->postJson('/api/rooms/BCDFGH/join')->assertNotFound();
        $this->phone($guest)->postJson('/api/rooms/x/join')->assertNotFound();
    }

    public function test_a_player_without_a_complete_import_stops_the_start(): void
    {
        $new = Player::create(['key' => 'new', 'name' => 'new'])->refresh();
        $this->phone($new)->postJson("/api/rooms/$this->code/join")->assertOk()->assertJsonPath('players.4.notReady', 'importing films');
        $new->update(['missing' => 'ratings']);
        $this->look($this->players[0])->assertJsonPath('players.4.notReady', 'ratings missing')->assertJsonMissingPath('possible');
        $this->act($this->players[0], 'start')->assertJsonMissingPath('starting');
        $this->act($new, 'leave');
        $this->act($this->players[0], 'start')->assertJsonPath('starting', true);
    }

    public function test_a_player_who_starts_a_new_game_24_hours_after_the_last_one_gets_their_new_films(): void
    {
        $player = $this->players[0];
        $enter = fn () => $this->phone($player)->postJson('/api/rooms')->assertOk();
        $item = '<item><pubDate>'.now()->addDay()->toRssString().'</pubDate><letterboxd:filmTitle>Brand new</letterboxd:filmTitle><letterboxd:filmYear>2026</letterboxd:filmYear></item>';
        Http::fake(['https://letterboxd.com/*' => Http::sequence()->pushFailedConnection()
            ->push("<rss xmlns:letterboxd=\"https://letterboxd.com\"><channel>$item</channel></rss>")]);
        $this->start();
        $this->assertSame(4, Player::where('played_at', '>', now()->subMinute())->count(), 'the game counts for all its players');

        $this->travel(23)->hours();
        $enter();
        $this->phone($player)->getJson('/api/me');
        Http::assertNothingSent();

        $this->travel(1)->hours();
        $this->phone($player)->getJson('/api/me');   // only to open the app is not a game
        Http::assertNothingSent();
        $enter();   // no answer: the player comes in with the saved library, and a reload does not ask again
        $enter();
        $this->assertDatabaseMissing('films', ['title' => 'Brand new']);
        $this->travel(11)->minutes();
        $enter();
        $enter();
        $this->assertDatabaseHas('films', ['title' => 'Brand new']);
        Http::assertSentCount(2);
    }

    public function test_too_few_shared_films(): void
    {
        foreach (array_slice($this->players, 0, 4) as $k => $player) {
            app(Library::class)->replace($player, array_map(fn ($i) => ['title' => $i < 6 ? "Shared $i" : "Film $i of $k", 'year' => 2000, 'rating' => 6, 'rewatch' => false, 'heart' => $k === 1], range(0, 24)), now()->toImmutable());
        }
        $this->look($this->players[0])->assertJsonPath('possible', 12);
        $this->start(20);
        $this->look($this->players[1])->assertJsonPath('game.total', 12);
    }

    public function test_nothing_sent_before_the_reveal_depends_on_the_answer_or_on_the_votes_of_others(): void
    {
        $this->start(20);
        $types = [];
        while ($game = $this->state()['game']) {
            $question = $game['questions'][$game['i']];
            $types[$question['type']] = true;
            $votes = [];
            foreach ($this->players as $k => $player) {
                $value = match ($question['type']) {
                    Question::GUESS => 1 + ($game['i'] + $k) % 10,
                    Question::VERSUS => $question['pair'][$k % 2],
                    default => [$this->players[$k]->id, $this->players[($k + 1) % 4]->id],
                };
                $votes[$player->id] = in_array($player->id, $question['pair'] ?? []) ? null : (is_array($value) ? array_values(array_intersect($game['players'], $value)) : $value);
                $this->act($player, 'select', ['i' => $game['i'], 'value' => $value, 'confirm' => $k === 0]);
            }

            // Change all secrets in the database. If the answer to a phone stays the same, it does not contain them.
            $row = DB::table('rooms')->where('code', $this->code)->first();
            foreach ($this->players as $player) {
                $before = $this->look($player)->assertJsonPath('game.phase', 'question')->assertJsonPath('game.selected', $votes[$player->id])->getContent();
                $state = json_decode($row->state, true);
                foreach ($state['game']['questions'] as $i => &$q) {
                    $q['answer'] = 'SECRET';
                    $q['unrated'] = $q['ratings'] = ['SECRET'];
                    if ($i !== $game['i']) {
                        $q = ['type' => 'SECRET', 'film' => ['id' => 0, 'title' => 'SECRET', 'year' => 1, 'poster' => 'SECRET'], 'answer' => 'SECRET'];
                    }
                }
                unset($q);
                foreach ($state['game']['selected'] as $id => &$selected) {
                    $selected = $id === $player->id ? $selected : 'SECRET';
                }
                unset($selected);
                DB::table('rooms')->where('code', $this->code)->update(['state' => json_encode($state)]);
                $this->assertSame($before, $this->look($player)->getContent());
                DB::table('rooms')->where('code', $this->code)->update(['state' => $row->state]);
            }

            $this->wait(30);
            $reveal = $this->look($this->players[3])->assertJsonPath('game.phase', 'reveal')->json('game');
            $this->assertEquals($question['answer'], $reveal['answer']);
            $this->assertEquals(array_filter($votes, fn ($v, $id) => ! in_array($id, $question['pair'] ?? []), ARRAY_FILTER_USE_BOTH), $reveal['votes']);
            foreach ($this->players as $player) {
                $this->act($player, 'continue', ['i' => $game['i']]);
            }
        }
        $this->assertCount(count(Question::TYPES), $types, 'all question types were tested');
        $end = $this->look($this->players[0])->assertJsonPath('screen', 'end')->json('ranking');
        $this->assertCount(4, $end);

        // Play again: new films first.
        $old = $this->state()['used'];
        $this->start(10);
        $this->assertSame([], array_intersect($old, array_map(fn ($q) => $q['film']['id'], $this->state()['game']['questions'])));
    }

    public function test_a_reload_gives_the_same_step_vote_and_score(): void
    {
        $this->start();
        $me = $this->players[2];
        $this->act($me, 'select', ['i' => 0, 'value' => 5]);
        $before = $this->look($me)->json();
        $this->phone($me)->getJson('/api/me')->assertJsonPath('player.room', $this->code)->assertJsonPath('player.playing', true);
        $this->assertSame($before, $this->phone($me)->postJson("/api/rooms/$this->code/join")->json());
    }

    public function test_the_library_is_closed_and_the_data_stays_during_a_game(): void
    {
        $this->start();
        $me = $this->players[1];
        $this->phone($me)->getJson('/api/me/library')->assertStatus(409);
        $this->phone($me)->deleteJson('/api/me')->assertStatus(409);
        // Also after the player opened a different room, because the first game still uses the films.
        $this->phone($me)->postJson('/api/rooms')->assertOk();
        $this->phone($me)->deleteJson('/api/me')->assertStatus(409);
        $this->assertDatabaseCount('players', 4);
        $this->travel(31)->minutes();
        $this->phone($me)->getJson('/api/me/library')->assertOk();
        $this->phone($me)->deleteJson('/api/me')->assertOk();
    }

    public function test_a_room_is_deleted_after_30_minutes_without_activity(): void
    {
        $this->travel(29)->minutes();
        $this->look($this->players[0])->assertOk();
        $this->travel(29)->minutes();
        $this->look($this->players[0])->assertOk();
        $this->travel(30)->minutes();
        $this->look($this->players[0])->assertNotFound();
        $this->getJson('/api/me')->assertJsonPath('player.room', null);
        $this->assertDatabaseCount('rooms', 0);
        $this->assertDatabaseCount('players', 4);
    }

    public function test_a_phone_without_a_player_gets_nothing(): void
    {
        $this->app['request']->cookies->replace([]);
        $this->defaultCookies = [];
        foreach (['', '/select', '/start'] as $action) {
            $this->json($action ? 'POST' : 'GET', "/api/rooms/$this->code$action")->assertUnauthorized();
        }
        $outsider = Player::create(['key' => 'new', 'name' => 'new']);
        $this->look($outsider)->assertStatus(410);
        $this->act($outsider, 'select', ['i' => 0, 'value' => [1]])->assertStatus(410);
    }

    public function test_online_the_page_uses_https_only(): void
    {
        $this->get('http://game.test/KWXPTR')->assertOk();
        $this->app['env'] = 'production';
        $this->get('http://game.test/KWXPTR')->assertRedirect('https://game.test/KWXPTR');
        $this->get('http://game.test/')->assertRedirect('https://game.test');
        $this->get('https://game.test/KWXPTR')->assertOk();
    }
}
