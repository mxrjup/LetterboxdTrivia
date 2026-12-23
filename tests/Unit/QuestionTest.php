<?php

namespace Tests\Unit;

use App\Game\Question;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** The six question types and each points rule. */
class QuestionTest extends TestCase
{
    private const GROUP = [1, 2, 3, 4];

    private static function did(?int $rating = null, bool $rewatch = false, bool $heart = false): array
    {
        return compact('rating', 'rewatch', 'heart');
    }

    public function test_type_1_who_gave_this_rating(): void
    {
        $q = Question::possible([1 => self::did(9), 2 => self::did(9), 3 => self::did()], self::GROUP);
        $this->assertSame([['v' => 9, 'answer' => [1, 2], 'unrated' => [3]]], $q[Question::RATING]);
    }

    public function test_type_2_who_watched_it(): void
    {
        $q = Question::possible([1 => self::did(9), 3 => self::did()], self::GROUP);
        $this->assertSame([1, 3], $q[Question::WATCHED][0]['answer']);
    }

    public function test_type_3_who_watched_it_again(): void
    {
        $q = Question::possible([1 => self::did(9, rewatch: true), 3 => self::did()], self::GROUP);
        $this->assertSame([1], $q[Question::AGAIN][0]['answer']);
    }

    public function test_type_4_guess_a_rating(): void
    {
        $q = Question::possible([1 => self::did(4), 2 => self::did(4), 3 => self::did()], self::GROUP);
        $this->assertSame([['who' => 1, 'answer' => 4], ['who' => 2, 'answer' => 4]], $q[Question::GUESS]);
    }

    public function test_type_5_who_liked_it_more(): void
    {
        $film = [1 => self::did(5), 2 => self::did(9), 3 => self::did(6)];   // 2.5, 4.5 and 3 stars
        $this->assertSame([['pair' => [1, 2], 'answer' => 2, 'ratings' => [2 => 9, 1 => 5]]], Question::possible($film, self::GROUP)[Question::VERSUS]);
        $this->assertArrayNotHasKey(Question::VERSUS, Question::possible($film, [1, 2]), 'only with 3 or more players');
        $this->assertSame([3, 4], Question::voters(['type' => 5, 'pair' => [1, 2]], self::GROUP));
        $this->assertSame(self::GROUP, Question::voters(['type' => 4, 'who' => 1], self::GROUP));
    }

    public function test_type_6_who_gave_it_a_heart(): void
    {
        $q = Question::possible([1 => self::did(9), 3 => self::did(heart: true)], self::GROUP);
        $this->assertSame([3], $q[Question::HEART][0]['answer']);
    }

    public function test_never_all_players_or_no_player(): void
    {
        $all = array_fill_keys(self::GROUP, self::did(9, true, true));
        $this->assertSame([Question::GUESS], array_keys(Question::possible($all, self::GROUP)));
        $this->assertSame([Question::WATCHED], array_keys(Question::possible([1 => self::did()], self::GROUP)));
        $this->assertSame([], Question::possible([7 => self::did(9)], self::GROUP), 'a film of a person who is not in the game');
        $this->assertSame([], Question::possible(array_fill_keys(self::GROUP, self::did()), self::GROUP));
    }

    public static function points(): array
    {
        $guess = ['type' => Question::GUESS, 'who' => 1, 'answer' => 4];   // player 1 gave 2 stars
        $some = ['type' => Question::RATING, 'answer' => [2, 4]];
        $versus = ['type' => Question::VERSUS, 'pair' => [1, 2], 'answer' => 2];

        return [
            '+3 each correct, -2 each wrong, 0 for no vote' => [$some, [1 => [2, 3], 2 => [2, 4], 3 => [1, 3], 4 => null], [1 => 1, 2 => 6, 3 => -4, 4 => 0]],
            'the same points for types 2, 3 and 6' => [['type' => Question::HEART] + $some, [1 => [4]], [1 => 3]],
            'the nearest guess and an exact memory' => [$guess, [1 => 4, 2 => 5, 3 => 8], [1 => 3, 2 => 3, 3 => 0]],
            'the selected player is wrong: 0' => [$guess, [1 => 5, 2 => 6, 3 => 8], [1 => 0, 2 => 3, 3 => 0]],
            'the selected player is not in the comparison' => [$guess, [1 => 4, 2 => 9, 3 => 10], [1 => 3, 2 => 3, 3 => 0]],
            'equally near, above and below: each one gets +3' => [$guess, [1 => null, 2 => 3, 3 => 5, 4 => 9], [1 => 0, 2 => 3, 3 => 3, 4 => 0]],
            'one other guesser, within half a star' => [$guess, [1 => 4, 2 => 5, 3 => null], [1 => 3, 2 => 3, 3 => 0]],
            'one other guesser, too far' => [$guess, [1 => 4, 2 => 6, 3 => null], [1 => 3, 2 => 0, 3 => 0]],
            'type 5: +3, -1, 0' => [$versus, [3 => 2, 4 => 1, 5 => null], [3 => 3, 4 => -1, 5 => 0]],
        ];
    }

    #[DataProvider('points')]
    public function test_points(array $question, array $votes, array $expected): void
    {
        $this->assertSame($expected, Question::points($question, $votes));
    }

    public function test_a_vote_from_a_phone_is_checked(): void
    {
        $many = ['type' => 1];
        $this->assertSame([2, 3], Question::vote($many, [3, 2, 3, 99, 'x'], self::GROUP));
        $this->assertNull(Question::vote($many, [], self::GROUP));
        $this->assertNull(Question::vote($many, 2, self::GROUP));
        $this->assertSame(10, Question::vote(['type' => 4], 10, self::GROUP));
        $this->assertNull(Question::vote(['type' => 4], 11, self::GROUP));
        $this->assertNull(Question::vote(['type' => 4], 0, self::GROUP));
        $this->assertSame(2, Question::vote(['type' => 5, 'pair' => [1, 2]], 2, self::GROUP));
        $this->assertNull(Question::vote(['type' => 5, 'pair' => [1, 2]], 3, self::GROUP));
    }

    public function test_equal_scores_share_a_place(): void
    {
        $r = Question::ranking([1 => 5, 2 => 9, 3 => -1, 4 => 9]);
        $this->assertSame([2, 4, 1, 3], array_column($r, 'id'));
        $this->assertSame([1, 1, 3, 4], array_column($r, 'place'));
    }
}
