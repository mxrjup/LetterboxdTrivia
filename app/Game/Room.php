<?php

namespace App\Game;

/**
 * The rules of a room and of the live game. All times are in milliseconds.
 *
 * There is no program that always runs: each request from a phone first calls tick(), which does all that must have
 * happened until now. This class knows nothing about the database or HTTP; $s is the full state.
 */
final class Room
{
    public const MINIMUM = 3;

    public const MAXIMUM = 8;

    public const COUNTS = [10, 15, 20];

    public const QUESTION = 30_000;

    public const REVEAL = 20_000;

    public const START = 1_500;       // time for all phones to hear about the start and to load the first poster

    public const AWAY = 8_000;        // no news from a phone for this time: not connected

    public const GONE = 60_000;       // the host changes, and a lobby forgets the player

    public const PAUSE = 600_000;     // a game with 0 or 1 connected player ends after this time

    public function __construct(public array $s) {}

    public static function open(string $code): self
    {
        return new self(['code' => $code, 'host' => null, 'count' => 10, 'used' => [], 'members' => [], 'game' => null, 'last' => null]);
    }

    // ---------- who is here

    /** Enters, or comes back. False if the room is full. */
    public function join(int $id, string $name, int $now): bool
    {
        if (! isset($this->s['members'][$id])) {
            $free = array_diff(range(0, self::MAXIMUM - 1), array_column($this->s['members'], 'head'));
            if (! $free) {
                return false;
            }
            $this->s['members'][$id] = ['name' => $name, 'head' => $free[array_rand($free)], 'seen' => $now, 'end' => false];
            $this->s['host'] ??= $id;
        }
        $this->s['members'][$id]['seen'] = $now;

        return true;
    }

    /** News from a phone. It is written only every 2 seconds, to keep the database quiet. */
    public function seen(int $id, int $now): void
    {
        if ($now - $this->s['members'][$id]['seen'] >= 2_000) {
            $this->s['members'][$id]['seen'] = $now;
        }
    }

    /** During a game the player is only absent: their films stay in the questions and they can come back. */
    public function leave(int $id, int $now): void
    {
        if ($this->plays($id)) {
            $this->s['members'][$id]['seen'] = 0;
        } else {
            unset($this->s['members'][$id]);
        }
        if ($this->s['host'] === $id) {
            $this->nextHost($now);
        }
    }

    /** Removes all that this room knows about a player (they delete their data). */
    public function forget(int $id, int $now): void
    {
        unset($this->s['last']['players'][$id]);
        $this->leave($id, $now);
    }

    public function has(int $id): bool
    {
        return isset($this->s['members'][$id]);
    }

    public function isHost(int $id): bool
    {
        return $this->s['host'] === $id;
    }

    /** True if this player is in the game that runs now. */
    public function plays(int $id): bool
    {
        return in_array($id, $this->s['game']['players'] ?? [], true);
    }

    private function connected(array $ids, int $now): array
    {
        return array_values(array_filter($ids, fn ($id) => $now - $this->s['members'][$id]['seen'] < self::AWAY));
    }

    /** The connected player who joined first after the host. */
    private function nextHost(int $now): void
    {
        $ids = array_keys($this->s['members']);
        $at = array_search($this->s['host'], $ids, true);
        $after = $at === false ? $ids : [...array_slice($ids, $at + 1), ...array_slice($ids, 0, $at)];
        // If the host is not in the list any more, the first player who is here becomes host.
        $this->s['host'] = $this->connected($after, $now)[0] ?? ($at === false ? $ids[0] ?? null : $this->s['host']);
    }

    // ---------- time

    public function tick(int $now): void
    {
        foreach ($this->s['members'] as $id => $member) {
            if ($now - $member['seen'] >= self::GONE) {
                if ($this->s['host'] === $id) {
                    $this->nextHost($now);
                }
                if (! $this->plays($id)) {
                    unset($this->s['members'][$id]);
                }
            }
        }
        if ($this->s['members'] && ! $this->has($this->s['host'])) {
            $this->nextHost($now);
        }
        if ($this->s['game']) {
            $this->tickGame($now);
        }
    }

    private function tickGame(int $now): void
    {
        $g = &$this->s['game'];
        $here = $this->connected($g['players'], $now);

        if ($g['paused']) {
            if (count($here) >= 2) {
                $g['ends'] = $now + $g['paused']['left'];
                $g['paused'] = null;
            } elseif ($now - $g['paused']['at'] >= self::PAUSE) {
                $this->finish();
            }

            return;
        }
        if (count($here) < 2) {
            // The pause started when the last but one phone went away. It is possible that no phone asked since then.
            $seen = array_map(fn ($id) => $this->s['members'][$id]['seen'], $g['players']);
            rsort($seen);
            $at = max($g['began'], min($now, $seen[1] + self::AWAY));
            $g['paused'] = ['at' => $at, 'left' => max(0, $g['ends'] - $at)];
            if ($now - $at >= self::PAUSE) {
                $this->finish();
            }

            return;
        }

        $done = match ($g['phase']) {
            'soon' => false,
            'question' => ! array_diff(Question::voters($this->question(), $here), $g['confirmed']),
            'reveal' => ! array_diff($here, $g['continued']),
        };
        if (! $done && $now < $g['ends']) {
            return;
        }
        match ($g['phase']) {
            'soon' => $this->ask(0, $now),
            'question' => $this->reveal($now),
            'reveal' => count($g['questions']) > $g['i'] + 1 ? $this->ask($g['i'] + 1, $now) : $this->finish(),
        };
    }

    // ---------- the game

    public function question(): array
    {
        return $this->s['game']['questions'][$this->s['game']['i']];
    }

    /**
     * @param  list<int>  $ids  the players
     * @param  list<array>  $questions  from Picker; film is ['id', 'title', 'year', 'poster']
     */
    public function start(array $ids, array $questions, int $now): bool
    {
        if ($this->s['game'] || ! $questions || count($ids) < self::MINIMUM || array_diff($ids, array_keys($this->s['members']))) {
            return false;
        }
        $this->s['game'] = [
            'players' => $ids, 'questions' => $questions, 'i' => 0, 'phase' => 'soon', 'began' => $now, 'ends' => $now + self::START, 'paused' => null,
            'selected' => [], 'confirmed' => [], 'continued' => [], 'scores' => array_fill_keys($ids, 0), 'before' => [], 'votes' => [], 'points' => [],
        ];

        return true;
    }

    private function ask(int $i, int $now): void
    {
        if ($i === 0) {
            $this->s['last'] = null;
            foreach (array_keys($this->s['members']) as $id) {
                $this->toLobby($id);
            }
        }
        $g = &$this->s['game'];
        // If the only connected players are the two players of a question 5, a later question comes first.
        $here = $this->connected($g['players'], $now);
        for ($k = $i; $k < count($g['questions']); $k++) {
            if (Question::voters($g['questions'][$k], $here)) {
                [$g['questions'][$i], $g['questions'][$k]] = [$g['questions'][$k], $g['questions'][$i]];
                break;
            }
        }
        $g = ['i' => $i, 'phase' => 'question', 'began' => $now, 'ends' => $now + self::QUESTION, 'selected' => [], 'confirmed' => [], 'continued' => []] + $g;
    }

    /** A selection can change until it is confirmed. At the end of the time, a selection counts as the vote. */
    public function select(int $id, int $i, mixed $value, bool $confirm): void
    {
        $g = &$this->s['game'];
        if (! $g || $g['phase'] !== 'question' || $g['i'] !== $i || in_array($id, $g['confirmed'], true)
            || ! in_array($id, Question::voters($this->question(), $g['players']), true)) {
            return;
        }
        $g['selected'][$id] = Question::vote($this->question(), $value, $g['players']);
        if ($confirm) {
            $g['confirmed'][] = $id;
        }
    }

    private function reveal(int $now): void
    {
        $g = &$this->s['game'];
        $g['votes'] = [];
        foreach (Question::voters($this->question(), $g['players']) as $id) {
            $g['votes'][$id] = $g['selected'][$id] ?? null;
        }
        $g['points'] = Question::points($this->question(), $g['votes']);
        $g['before'] = $g['scores'];
        foreach ($g['points'] as $id => $points) {
            $g['scores'][$id] += $points;
        }
        $g = ['phase' => 'reveal', 'began' => $now, 'ends' => $now + self::REVEAL] + $g;
    }

    public function continue(int $id, int $i): void
    {
        $g = &$this->s['game'];
        if ($g && $g['phase'] === 'reveal' && $g['i'] === $i && $this->plays($id) && ! in_array($id, $g['continued'], true)) {
            $g['continued'][] = $id;
        }
    }

    private function finish(): void
    {
        $g = $this->s['game'];
        $this->s['last'] = ['players' => []];
        foreach ($g['scores'] as $id => $total) {
            $member = &$this->s['members'][$id];
            $member['end'] = true;
            $this->s['last']['players'][$id] = ['name' => $member['name'], 'head' => $member['head'], 'total' => $total];
            unset($member);
        }
        $asked = $g['phase'] === 'soon' ? [] : array_slice($g['questions'], 0, $g['i'] + 1);
        $this->s['used'] = array_values(array_unique([...$this->s['used'], ...array_map(fn ($q) => $q['film']['id'], $asked)]));
        $this->s['game'] = null;
    }

    // ---------- lobby

    /** The first touch wins: a character that another player has is refused. */
    public function setHead(int $id, int $head): void
    {
        if (! $this->s['game'] && $head >= 0 && $head < self::MAXIMUM && ! in_array($head, array_column($this->s['members'], 'head'), true)) {
            $this->s['members'][$id]['head'] = $head;
        }
    }

    public function setCount(int $id, int $count): void
    {
        if ($this->isHost($id) && in_array($count, self::COUNTS, true)) {
            $this->s['count'] = $count;
        }
    }

    public function toLobby(int $id): void
    {
        $this->s['members'][$id]['end'] = false;
    }

    // ---------- what one phone may know

    /**
     * Before the reveal, this never contains the correct answer or the selection of another player.
     *
     * @param  array<int, ?string>  $notReady  player id => what is missing
     */
    public function view(int $me, int $now, array $notReady = []): array
    {
        $s = $this->s;
        $g = $s['game'];
        $screen = match (true) {
            $g && ! $this->plays($me) => 'started',
            $g && $g['phase'] !== 'soon' => 'game',
            $s['members'][$me]['end'] && $s['last'] => 'end',
            default => 'lobby',
        };
        $people = match ($screen) {
            'started', 'game' => array_replace(array_flip($g['players']), array_intersect_key($s['members'], array_flip($g['players']))),
            'end' => $s['last']['players'],
            'lobby' => $s['members'],
        };
        $view = [
            'code' => $s['code'], 'now' => $now, 'screen' => $screen, 'me' => $me, 'host' => $s['host'], 'count' => $s['count'],
            'hostName' => $s['members'][$s['host']]['name'],
            'players' => array_map(fn ($id, $p) => ['id' => $id, 'name' => $p['name'], 'head' => $p['head']]
                + (array_key_exists($id, $notReady) && $screen === 'lobby' ? ['notReady' => $notReady[$id] ? "$notReady[$id] missing" : 'importing films'] : []), array_keys($people), $people),
        ];

        return $view + match ($screen) {
            'started' => ['i' => $g['i'], 'total' => count($g['questions'])],
            'game' => ['game' => $this->viewGame($me, $now)],
            'end' => ['ranking' => Question::ranking(array_map(fn ($p) => $p['total'], $s['last']['players']))],
            'lobby' => [],
        } + ($g && $g['phase'] === 'soon' ? ['starting' => true, 'preload' => $g['questions'][0]['film']['poster']] : []);
    }

    private function viewGame(int $me, int $now): array
    {
        $g = $this->s['game'];
        $q = $this->question();
        $here = $this->connected($g['players'], $now);
        $voters = Question::voters($q, $here);
        $view = [
            'i' => $g['i'], 'total' => count($g['questions']), 'phase' => $g['phase'], 'ends' => $g['ends'], 'paused' => $g['paused']['left'] ?? null,
            'film' => array_diff_key($q['film'], ['id' => 0]), 'type' => $q['type'],
            'absent' => array_values(array_diff($g['players'], $here)),
        ] + array_intersect_key($q, ['v' => 0, 'who' => 0, 'pair' => 0]);

        if ($g['phase'] === 'question') {
            return $view + [
                'voters' => $voters, 'confirmed' => array_values(array_intersect($voters, $g['confirmed'])),
                'selected' => $g['selected'][$me] ?? null, 'done' => in_array($me, $g['confirmed'], true),
            ];
        }

        return $view + array_intersect_key($q, ['answer' => 0, 'unrated' => 0]) + [
            'ratings' => (object) ($q['ratings'] ?? []),
            'votes' => (object) $g['votes'], 'points' => (object) $g['points'], 'here' => $here, 'continued' => array_values(array_intersect($here, $g['continued'])),
            'before' => array_column(Question::ranking($g['before']), 'id'), 'ranking' => Question::ranking($g['scores']),
            'preload' => $g['questions'][$g['i'] + 1]['film']['poster'] ?? null,
        ];
    }
}
