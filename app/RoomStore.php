<?php

namespace App;

use App\Game\Room;
use Closure;
use Illuminate\Support\Facades\DB;

/** Rooms are temporary rows in the database. */
class RoomStore
{
    public const LIFE = 1_800_000;   // a room without activity for 30 minutes is deleted

    private const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';   // no vowels: a code is never a word

    public function create(): string
    {
        $this->clean();
        do {
            $code = implode('', array_map(fn () => self::LETTERS[random_int(0, 19)], range(1, 6)));
        } while (! DB::table('rooms')->insertOrIgnore(['code' => $code, 'state' => json_encode(Room::open($code)->s), 'active_at' => $this->now()]));

        return $code;
    }

    public function read(?string $code): ?Room
    {
        $row = $code ? DB::table('rooms')->where('code', $code)->where('active_at', '>', $this->now() - self::LIFE)->first() : null;

        return $row ? new Room(json_decode($row->state, true)) : null;
    }

    /**
     * Only one phone at a time changes a room. The transaction starts with a write, not with a read: thus the other
     * phones wait for their turn in MariaDB and also in SQLite.
     */
    public function change(string $code, Closure $change): ?Room
    {
        return DB::transaction(function () use ($code, $change) {
            DB::table('rooms')->where('code', $code)->where('active_at', '>', $this->now() - self::LIFE)->update(['active_at' => $this->now()]);
            if ($room = $this->read($code)) {
                $change($room);
                DB::table('rooms')->where('code', $code)->update(['state' => json_encode($room->s), 'active_at' => $this->now()]);
            }

            return $room;
        }, 5);
    }

    /** @return array<string, Room> all rooms that know this player */
    public function with(int $playerId): array
    {
        $rooms = array_filter(array_map($this->read(...), DB::table('rooms')->pluck('code', 'code')->all()));

        return array_filter($rooms, fn (Room $room) => $room->has($playerId) || isset($room->s['last']['players'][$playerId]));
    }

    public function clean(): void
    {
        DB::table('rooms')->where('active_at', '<=', $this->now() - self::LIFE)->delete();
    }

    public function now(): int
    {
        return now()->getTimestampMs();
    }
}
