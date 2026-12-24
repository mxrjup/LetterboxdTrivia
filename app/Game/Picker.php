<?php

namespace App\Game;

/** Selects the films and the questions of a game. */
final class Picker
{
    /** @var array<int, array<int, list<array>>> film id => type => possible questions */
    private array $possible = [];

    /** @var array<int, bool> film id => two or more players watched it */
    private array $shared = [];

    /**
     * @param  array<int, array<int, array>>  $films  film id => player id => what the player did
     * @param  list<int>  $ids  all players of the game
     */
    public function __construct(array $films, private array $ids)
    {
        foreach ($films as $id => $film) {
            if ($questions = Question::possible($film, $ids)) {
                $this->possible[$id] = $questions;
                $this->shared[$id] = count(array_intersect_key($film, array_flip($ids))) > 1;
            }
        }
    }

    /** How many questions the group's films can supply. Films with one viewer make a maximum of half of them. */
    public function count(int $wanted): int
    {
        $shared = count(array_filter($this->shared));

        return min($wanted, $shared + min($shared, count($this->shared) - $shared));
    }

    /**
     * @param  list<int>  $used  films of the last games: new films come first
     * @return list<array> questions with type and film (id)
     */
    public function pick(int $wanted, array $used = []): array
    {
        $total = $this->count($wanted);
        $used = array_flip($used);
        $order = array_keys($this->possible);
        shuffle($order);

        // Best films first: new and shared, new with one viewer, then the films of the last games.
        $pools = [[], [], [], []];
        foreach ($order as $film) {
            $pools[(isset($used[$film]) ? 2 : 0) + ($this->shared[$film] ? 0 : 1)][$film] = true;
        }

        $questions = [];
        $types = array_fill_keys(Question::TYPES, 0);
        $guess = $versus = array_fill_keys($this->ids, 0);   // how many times each player was selected
        $singles = 0;

        while (count($questions) < $total) {
            $last = array_column(array_slice($questions, -2), 'type');
            $blocked = count($last) === 2 && $last[0] === $last[1] ? $last[0] : null;
            $open = array_filter($pools, fn ($k) => $k % 2 === 0 || $singles < intdiv($total, 2), ARRAY_FILTER_USE_KEY);
            [$pool, $type] = $this->type($open, $types, $blocked) ?? $this->type($open, $types, null);

            $candidates = array_filter(array_keys($pools[$pool]), fn ($film) => isset($this->possible[$film][$type]));
            [$film, $question] = match ($type) {
                Question::GUESS => $this->fair($candidates, $type, fn ($q) => $guess[$q['who']]),
                Question::VERSUS => $this->fair($candidates, $type, fn ($q) => $versus[$q['pair'][0]] + $versus[$q['pair'][1]]),
                default => $this->fair($candidates, $type, fn () => 0),
            };

            unset($pools[$pool][$film]);
            $types[$type]++;
            $singles += $pool % 2;
            if ($type === Question::GUESS) {
                $guess[$question['who']]++;
            }
            foreach ($question['pair'] ?? [] as $id) {
                $versus[$id]++;
            }
            $questions[] = ['type' => $type, 'film' => $film] + $question;
        }

        return $questions;
    }

    /** The first pool that has a type that is not blocked, and in it the type with the fewest questions until now. */
    private function type(array $pools, array $counts, ?int $blocked): ?array
    {
        foreach ($pools as $k => $pool) {
            $types = [];
            foreach ($pool as $film => $_) {
                $types += $this->possible[$film];
                if (count($types) === count(Question::TYPES)) {
                    break;
                }
            }
            unset($types[$blocked ?? 0]);
            if ($types) {
                $counts = array_intersect_key($counts, $types);
                $least = array_keys($counts, min($counts), true);

                return [$k, $least[array_rand($least)]];
            }
        }

        return null;
    }

    /** The first film that has a question for the players who were selected the fewest times. The films are already in random order. */
    private function fair(array $films, int $type, \Closure $times): array
    {
        $best = null;
        foreach ($films as $film) {
            $questions = $this->possible[$film][$type];
            shuffle($questions);
            foreach ($questions as $question) {
                $n = $times($question);
                if ($best === null || $n < $best[0]) {
                    $best = [$n, $film, $question];
                }
                if ($n === 0) {
                    break 2;
                }
            }
        }

        return [$best[1], $best[2]];
    }
}
