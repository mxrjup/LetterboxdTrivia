<?php

namespace Tests\Unit;

use App\Game\Room;
use PHPUnit\Framework\TestCase;

/** The live game on an invented clock: $this->now is in milliseconds. */
class RoomTest extends TestCase
{
    private int $now = 1_000_000;

    private Room $room;

    /** Lets time pass. The phones of $here ask for news each second. */
    private function pass(float $seconds, array $here = [1, 2, 3, 4]): void
    {
        for ($ms = $seconds * 1000; $ms > 0; $ms -= 1000) {
            $this->now += (int) min(1000, $ms);
            foreach ($here as $id) {
                $this->room->join($id, "player_$id", $this->now);
                $this->room->tick($this->now);
            }
        }
    }

    private function lobby(int $players = 4): void
    {
        $this->room = Room::open('KWXPTR');
        foreach (range(1, $players) as $id) {
            $this->assertTrue($this->room->join($id, "player_$id", $this->now));
        }
    }

    private static function questions(int $count = 3, array $change = []): array
    {
        return array_map(fn ($k) => ($change[$k] ?? []) + ['type' => 2, 'answer' => [2, 3], 'film' => ['id' => 100 + $k, 'title' => "Film $k", 'year' => 2000, 'poster' => "/$k.jpg"]], range(0, $count - 1));
    }

    private function game(int $players = 4, int $count = 3, array $change = []): void
    {
        $this->lobby($players);
        $this->assertTrue($this->room->start(range(1, $players), self::questions($count, $change), $this->now));
        $this->pass(1.5, range(1, $players));
        $this->assertSame('question', $this->phase());
    }

    private function phase(): ?string
    {
        return $this->room->s['game']['phase'] ?? null;
    }

    private function vote(int $id, mixed $value, bool $confirm = true): void
    {
        $this->room->select($id, $this->room->s['game']['i'], $value, $confirm);
        $this->room->tick($this->now);
    }

    public function test_characters_are_unique_and_eight_players_fit(): void
    {
        $this->lobby(8);
        $heads = array_column($this->room->s['members'], 'head');
        $this->assertCount(8, array_unique($heads));
        $this->assertFalse($this->room->join(9, 'player_9', $this->now), 'the room is full');
        $this->room->setHead(1, $heads[1]);
        $this->assertSame($heads[0], $this->room->s['members'][1]['head'], 'the character of another player is refused');

        $this->room->leave(2, $this->now);
        $this->room->setHead(1, $heads[1]);
        $this->assertSame($heads[1], $this->room->s['members'][1]['head'], 'now it is free');
    }

    public function test_all_phones_get_the_question_at_the_same_time_and_it_closes_after_30_seconds(): void
    {
        $this->game();
        $this->assertSame(30_000, $this->room->s['game']['ends'] - $this->room->s['game']['began']);
        $this->pass(29);
        $this->assertSame('question', $this->phase());
        $this->pass(1);
        $this->assertSame('reveal', $this->phase());
        $this->assertSame([1 => null, 2 => null, 3 => null, 4 => null], $this->room->s['game']['votes']);
    }

    public function test_a_vote_can_change_until_it_is_confirmed(): void
    {
        $this->game();
        $this->vote(1, [4], false);
        $this->vote(1, [2]);
        $this->vote(1, [3]);
        $this->assertSame([2], $this->room->s['game']['selected'][1]);
        $this->room->select(2, 1, [1], true);   // a late message for a different question
        $this->assertArrayNotHasKey(2, $this->room->s['game']['selected']);
    }

    public function test_it_closes_when_all_have_confirmed_and_a_selection_counts_at_the_end_of_the_time(): void
    {
        $this->game();
        $this->vote(1, [2, 3]);
        $this->vote(2, null);
        $this->vote(3, [1]);
        $this->assertSame('question', $this->phase());
        $this->vote(4, [2]);
        $this->assertSame('reveal', $this->phase());
        $this->assertSame([1 => 6, 2 => 0, 3 => -2, 4 => 3], $this->room->s['game']['scores']);

        $this->pass(20);
        $this->assertSame([1, 'question'], [$this->room->s['game']['i'], $this->phase()], 'the next question starts after 20 seconds');
        $this->vote(3, [2], false);   // selected, not confirmed
        $this->pass(30);
        $this->assertSame([1 => 6, 2 => 0, 3 => 1, 4 => 3], $this->room->s['game']['scores']);
    }

    public function test_the_next_question_starts_when_all_connected_players_continue(): void
    {
        $this->game();
        $this->pass(30, [1, 2, 3]);
        foreach ([1, 2, 3] as $id) {
            $this->assertSame('reveal', $this->phase());
            $this->room->continue($id, 0);
            $this->room->tick($this->now);
        }
        $this->assertSame('question', $this->phase());
    }

    public function test_the_game_does_not_wait_for_an_absent_player_who_can_come_back(): void
    {
        $this->game();
        $this->pass(9, [1, 2, 3]);
        $this->assertSame([4], $this->room->view(1, $this->now)['game']['absent']);
        foreach ([1, 2, 3] as $id) {
            $this->vote($id, [2]);
        }
        $this->assertSame('reveal', $this->phase());
        $this->assertSame(0, $this->room->s['game']['points'][4]);
        $this->pass(20, [1, 2, 3]);
        $this->pass(1);
        $this->assertSame([], $this->room->view(4, $this->now)['game']['absent']);
        $this->vote(4, [2, 3]);
        $this->assertSame([2, 3], $this->room->view(4, $this->now)['game']['selected']);
    }

    public function test_the_players_of_question_5_do_not_vote(): void
    {
        $this->game(change: [0 => ['type' => 5, 'pair' => [1, 2], 'answer' => 2, 'ratings' => [2 => 9, 1 => 2]]]);
        $this->vote(1, 1);
        $this->vote(3, 2);
        $this->assertSame([3], $this->room->view(4, $this->now)['game']['confirmed']);
        $this->vote(4, 1);
        $this->assertSame([3 => 2, 4 => 1], $this->room->s['game']['votes']);
        $this->assertSame([1 => 0, 2 => 0, 3 => 3, 4 => -1], $this->room->s['game']['scores']);
    }

    public function test_if_only_the_two_players_of_question_5_are_here_a_later_question_comes_first(): void
    {
        $this->game(3, 3, [1 => ['type' => 5, 'pair' => [1, 2], 'answer' => 2, 'ratings' => [2 => 9, 1 => 2]]]);
        $this->pass(50, [1, 2]);
        $this->assertSame([2, 5, 'question', 102], [$this->room->question()['type'], $this->room->s['game']['questions'][2]['type'], $this->phase(), $this->room->question()['film']['id']]);
    }

    public function test_the_game_continues_with_2_players_and_pauses_with_1(): void
    {
        $this->game();
        $this->pass(10, [1, 2]);
        $this->assertNull($this->room->s['game']['paused']);
        $this->pass(10, [1]);   // player 2 counts as here for 8 seconds: 18 of the 30 seconds are used
        $this->assertSame(12_000, $this->room->view(1, $this->now)['game']['paused']);
        $this->pass(300, [1]);
        $this->assertSame('question', $this->phase());
        $this->pass(1, [1, 2]);
        $this->assertNull($this->room->s['game']['paused']);
        $this->pass(10, [1, 2]);
        $this->assertSame('question', $this->phase());
        $this->pass(3, [1, 2]);
        $this->assertSame('reveal', $this->phase());
    }

    public function test_a_paused_game_ends_after_10_minutes_also_if_no_phone_asked(): void
    {
        $this->game();
        $this->vote(1, [2]);
        $this->pass(607, [1]);   // the pause started after 8 seconds
        $this->assertSame('question', $this->phase());

        $this->pass(1, [1]);
        $this->assertSame('end', $this->room->view(1, $this->now)['screen']);

        $this->game();
        $this->now += 100_000;   // all phones are locked
        $this->room->join(3, 'player_3', $this->now);
        $this->room->tick($this->now);
        $this->assertSame(22_000, $this->room->s['game']['paused']['left'], 'the time stopped 8 seconds after the last news');
        $this->now += 600_000;
        $this->room->join(3, 'player_3', $this->now);
        $this->room->tick($this->now);
        $this->assertNull($this->phase());
    }

    public function test_the_host_changes_after_60_seconds(): void
    {
        $this->game();
        $this->pass(59, [2, 3, 4]);
        $this->assertTrue($this->room->isHost(1));
        $this->pass(1, [2, 3, 4]);
        $this->assertTrue($this->room->isHost(2), 'the player who joined first after the host');
        $this->pass(5);
        $this->assertTrue($this->room->isHost(2), 'the old host does not become host again');
        $this->room->leave(2, $this->now);
        $this->assertTrue($this->room->isHost(3));
        $this->assertTrue($this->room->has(2), 'a player who leaves a game is only absent');
    }

    public function test_the_lobby_forgets_a_player_after_60_seconds(): void
    {
        $this->lobby();
        $this->pass(60, [3, 4]);
        $this->assertSame([3, 4], array_keys($this->room->s['members']));
        $this->assertTrue($this->room->isHost(3));
        $this->pass(1, [1, 3, 4]);
        $this->assertSame([3, 4, 1], array_keys($this->room->s['members']));
    }

    public function test_a_person_who_comes_during_a_game_waits_for_the_next_one(): void
    {
        $this->game(3, 1);
        $all = [1, 2, 3, 4];
        $this->pass(1, $all);
        $view = $this->room->view(4, $this->now);
        $this->assertSame(['started', 3, 1], [$view['screen'], count($view['players']), $view['total']]);
        $this->pass(50, $all);
        $this->assertSame('lobby', $this->room->view(4, $this->now)['screen']);
        $end = $this->room->view(1, $this->now);
        $this->assertSame(['end', 3], [$end['screen'], count($end['players'])]);
        $this->room->toLobby(1);
        $this->assertSame('lobby', $this->room->view(1, $this->now)['screen']);
        $this->assertSame([100], $this->room->s['used']);
        $this->assertTrue($this->room->start($all, self::questions(), $this->now));
        $this->pass(1.5, $all);
        $this->assertSame('game', $this->room->view(2, $this->now)['screen']);
    }

    public function test_the_start_needs_3_players(): void
    {
        $this->lobby(2);
        $this->assertFalse($this->room->start([1, 2], self::questions(), $this->now));
        $this->lobby(3);
        $this->assertFalse($this->room->start([1, 2, 9], self::questions(), $this->now));
        $this->assertFalse($this->room->start([1, 2, 3], [], $this->now));
        $this->assertTrue($this->room->start([1, 2, 3], self::questions(), $this->now));
        $this->assertFalse($this->room->start([1, 2, 3], self::questions(), $this->now), 'a second touch on Start');
        $view = $this->room->view(1, $this->now);
        $this->assertSame(['lobby', '/0.jpg'], [$view['screen'], $view['preload']], 'the phones load the first poster before the question');
    }

    public function test_nothing_secret_is_in_the_view_before_the_reveal(): void
    {
        foreach ([
            ['type' => 1, 'v' => 7, 'answer' => [2, 3], 'unrated' => [4]],
            ['type' => 4, 'who' => 1, 'answer' => 7],
            ['type' => 5, 'pair' => [1, 2], 'answer' => 2, 'ratings' => [2 => 9, 1 => 2]],
        ] as $question) {
            $this->game(change: [0 => $question]);
            $this->vote(3, $question['type'] === 1 ? [2, 3] : ($question['type'] === 4 ? 7 : 2));
            foreach ([1, 2, 4] as $id) {
                $game = $this->room->view($id, $this->now)['game'];
                $this->assertEqualsCanonicalizing([...['i', 'total', 'phase', 'ends', 'paused', 'film', 'type', 'absent', 'voters', 'confirmed', 'selected', 'done'],
                    ...array_intersect(['v', 'who', 'pair'], array_keys($question))], array_keys($game));
                $this->assertNull($game['selected']);
                $this->assertSame(['title', 'year', 'poster'], array_keys($game['film']));
            }
            $this->pass(30);
            $this->assertSame($question['answer'], $this->room->view(1, $this->now)['game']['answer']);
        }
    }
}
