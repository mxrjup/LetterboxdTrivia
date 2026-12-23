<?php

namespace Tests\Unit;

use App\Game\Picker;
use App\Game\Question;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Each rule for the selection of the questions, on many random games. */
class PickerTest extends TestCase
{
    public static function playerGroups(): array
    {
        $group = self::inventedGroup();
        mt_srand(7);
        $large = [];
        foreach (range(1, 400) as $film) {
            foreach (range(1, 8) as $id) {
                if (mt_rand(0, 9) < 3) {
                    $large[$film][$id] = ['rating' => mt_rand(0, 9) ? mt_rand(1, 10) : null, 'rewatch' => ! mt_rand(0, 6), 'heart' => ! mt_rand(0, 4)];
                }
            }
        }

        return ['four invented players' => [$group, [1, 2, 3, 4]], 'three of them' => [$group, [1, 2, 4]], 'eight players' => [$large, range(1, 8)]];
    }

    #[DataProvider('playerGroups')]
    public function test_all_selection_rules(array $films, array $ids): void
    {
        $picker = new Picker($films, $ids);
        $seen = [];
        foreach (range(1, 60) as $seed) {
            mt_srand($seed);
            $count = [10, 15, 20][$seed % 3];
            $questions = $picker->pick($count);

            $this->assertCount($count, $questions);
            $this->assertCount($count, array_unique(array_column($questions, 'film')), 'no film twice');

            $guess = $versus = array_fill_keys($ids, 0);
            foreach ($questions as $k => $q) {
                $film = array_intersect_key($films[$q['film']], array_flip($ids));
                $seen[$q['type']] = true;
                $this->assertGreaterThan(1, count($film), 'films that two or more players watched come first');
                $this->assertTrue($k < 2 || ! ($questions[$k - 1]['type'] === $q['type'] && $questions[$k - 2]['type'] === $q['type']), 'not three times in a row');
                if (in_array($q['type'], [1, 2, 3, 6])) {
                    $this->assertNotEmpty($q['answer']);
                    $this->assertLessThan(count($ids), count($q['answer']));
                }
                match ($q['type']) {
                    Question::RATING => $this->assertSame(array_keys(array_filter($film, fn ($p) => $p['rating'] === $q['v'])), $q['answer']),
                    Question::WATCHED => $this->assertSame(array_keys($film), $q['answer']),
                    Question::AGAIN => $this->assertSame(array_keys(array_filter($film, fn ($p) => $p['rewatch'])), $q['answer']),
                    Question::HEART => $this->assertSame(array_keys(array_filter($film, fn ($p) => $p['heart'])), $q['answer']),
                    Question::GUESS => $this->assertSame($film[$q['who']]['rating'], $q['answer']),
                    Question::VERSUS => $this->assertGreaterThanOrEqual(4, $film[$q['answer']]['rating'] - $film[current(array_diff($q['pair'], [$q['answer']]))]['rating']),
                };
                $q['type'] === Question::GUESS && $guess[$q['who']]++;
                foreach ($q['pair'] ?? [] as $id) {
                    $versus[$id]++;
                }
            }
            $this->assertLessThanOrEqual(1, max($guess) - min($guess), 'question 4 selects each player about the same number of times');
            $this->assertLessThanOrEqual(2, max($versus) - min($versus), 'question 5 too');
        }
        ksort($seen);
        $this->assertSame([1, 2, 3, 4, 5, 6], array_keys($seen), 'all types are used');
    }

    private static function film(int ...$viewers): array
    {
        return array_fill_keys($viewers, ['rating' => null, 'rewatch' => false, 'heart' => false]);
    }

    public function test_films_with_one_viewer_are_at_most_half(): void
    {
        $films = array_merge(array_fill(0, 6, self::film(1, 2)), array_fill(0, 30, self::film(1)));
        $picker = new Picker($films, [1, 2, 3]);
        $this->assertSame(12, $picker->count(20));
        $questions = $picker->pick(20);
        $this->assertCount(12, $questions, 'a shorter game is possible');
        $this->assertCount(6, array_filter($questions, fn ($q) => count($q['answer']) === 1));
        $this->assertSame(0, (new Picker(array_fill(0, 30, self::film(1)), [1, 2, 3]))->count(20), 'no shared film');
    }

    public function test_only_one_type_is_possible(): void
    {
        $questions = (new Picker(array_fill(0, 12, self::film(1, 2)), [1, 2, 3]))->pick(10);
        $this->assertSame([Question::WATCHED], array_values(array_unique(array_column($questions, 'type'))));
    }

    public function test_a_new_game_uses_new_films_first(): void
    {
        [$films, $ids] = self::playerGroups()['four invented players'];
        $picker = new Picker($films, $ids);
        $first = array_column($picker->pick(20), 'film');
        $this->assertSame([], array_intersect($first, array_column($picker->pick(20, $first), 'film')));

        $few = array_fill(0, 10, self::film(1, 2));
        $used = range(0, 5);
        $second = array_column((new Picker($few, [1, 2, 3]))->pick(10, $used), 'film');
        $this->assertCount(10, $second, 'old films are used again if there are not enough new ones');
        $this->assertEqualsCanonicalizing([6, 7, 8, 9], array_slice($second, 0, 4));
    }
}
