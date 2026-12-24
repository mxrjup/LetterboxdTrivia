<?php

namespace App\Game;

/**
 * The five questions: who can vote, what is correct, and how many points a vote gives.
 * A question is an array: type, film, answer, and v (rating), who (one player) or pair (two players).
 * Ratings are in half stars, 1 to 10. No storage and no screen code here.
 */
final class Question
{
    public const RATING = 1;    // Who gave this rating?

    public const WATCHED = 2;   // Who watched it?

    public const GUESS = 4;     // Guess a friend's rating. Number 3 was "Who watched it again?"; it does not exist any more

    public const VERSUS = 5;    // Who liked it more?

    public const HEART = 6;     // Who gave it a heart?

    public const TYPES = [self::RATING, self::WATCHED, self::GUESS, self::VERSUS, self::HEART];

    public const GAP = 4;       // question 5: the ratings differ by 2 stars or more

    /**
     * The questions of each type that are possible with this film and this group.
     *
     * @param  array<int, array{rating: ?int, rewatch: bool, heart: bool}>  $film  player id => what the player did
     * @param  list<int>  $ids  all players of the game
     * @return array<int, list<array>> type => possible questions
     */
    public static function possible(array $film, array $ids): array
    {
        $film = array_intersect_key($film, array_flip($ids));
        $rated = array_filter(array_map(fn ($p) => $p['rating'], $film));
        $out = [];
        // Never a film where the correct answer is all players or no player.
        $some = fn (array $answer) => $answer && count($answer) < count($ids);

        foreach (array_unique($rated) as $v) {
            if ($some($answer = array_keys($rated, $v, true))) {
                $out[self::RATING][] = ['v' => $v, 'answer' => $answer, 'unrated' => array_keys(array_diff_key($film, $rated))];
            }
        }
        foreach ([
            self::WATCHED => array_keys($film),
            self::HEART => array_keys(array_filter($film, fn ($p) => $p['heart'])),
        ] as $type => $answer) {
            if ($some($answer)) {
                $out[$type][] = ['answer' => $answer];
            }
        }
        foreach ($rated as $who => $v) {
            $out[self::GUESS][] = ['who' => $who, 'answer' => $v];
        }
        if (count($ids) >= 3) {
            foreach ($rated as $a => $va) {
                foreach ($rated as $b => $vb) {
                    if ($va - $vb >= self::GAP) {
                        $out[self::VERSUS][] = ['pair' => $a < $b ? [$a, $b] : [$b, $a], 'answer' => $a, 'ratings' => [$a => $va, $b => $vb]];
                    }
                }
            }
        }

        return $out;
    }

    /** Question 5: the two players of the question do not vote. */
    public static function voters(array $question, array $ids): array
    {
        return array_values(array_diff($ids, $question['pair'] ?? []));
    }

    /** A vote from a phone, checked. null means no vote. */
    public static function vote(array $question, mixed $value, array $ids): int|array|null
    {
        return match (true) {
            $question['type'] === self::GUESS => is_int($value) && $value >= 1 && $value <= 10 ? $value : null,
            $question['type'] === self::VERSUS => in_array($value, $question['pair'], true) ? $value : null,
            default => is_array($value) ? (array_values(array_intersect($ids, array_filter($value, is_int(...)))) ?: null) : null,
        };
    }

    /**
     * @param  array<int, int|array|null>  $votes  player id => vote
     * @return array<int, int> player id => points won or lost
     */
    public static function points(array $question, array $votes): array
    {
        $answer = $question['answer'];
        $points = [];

        if ($question['type'] === self::GUESS) {
            // The selected player remembers their own rating. They do not count for the nearest guess.
            $guesses = array_filter($votes, fn ($v, $id) => $v !== null && $id !== $question['who'], ARRAY_FILTER_USE_BOTH);
            $far = array_map(fn ($v) => abs($v - $answer), $guesses);
            $nearest = $far ? min($far) : 0;
            foreach ($votes as $id => $v) {
                $points[$id] = match (true) {
                    $id === $question['who'] => $v === $answer ? 3 : 0,
                    // Only one guess: it must be within half a star.
                    isset($far[$id]) => $far[$id] === $nearest && (count($far) > 1 || $nearest <= 1) ? 3 : 0,
                    default => 0,
                };
            }

            return $points;
        }

        foreach ($votes as $id => $v) {
            $points[$id] = match (true) {
                $v === null => 0,
                $question['type'] === self::VERSUS => $v === $answer ? 3 : -1,
                default => array_sum(array_map(fn ($x) => in_array($x, $answer, true) ? 3 : -2, $v)),
            };
        }

        return $points;
    }

    /**
     * Best first. Equal scores share a place.
     *
     * @param  array<int, int>  $scores  in the order in which the players joined
     * @return list<array{id: int, total: int, place: int}>
     */
    public static function ranking(array $scores): array
    {
        arsort($scores);   // equal scores keep their order
        $out = [];
        foreach ($scores as $id => $total) {
            $out[] = ['id' => $id, 'total' => $total, 'place' => 1 + count(array_filter($scores, fn ($s) => $s > $total))];
        }

        return $out;
    }
}
