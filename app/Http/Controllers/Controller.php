<?php

namespace App\Http\Controllers;

use App\Game\Room;
use App\Imports;
use App\Library;
use App\Models\Player;
use App\RoomStore;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

abstract class Controller
{
    public function __construct(protected Library $library, protected RoomStore $rooms) {}

    /** The phone remembers its player with one encrypted cookie. */
    protected function player(Request $request): ?Player
    {
        return Player::find((int) $request->cookie('player'));
    }

    protected function mustPlayer(Request $request): Player
    {
        return $this->player($request) ?? abort(401);
    }

    protected function room(Player $player): ?Room
    {
        return $this->rooms->read($player->room);
    }

    /** What the phone knows about its own player. */
    protected function account(?Player $player): array
    {
        $room = $player ? $this->room($player) : null;

        return ['player' => $player ? [
            'name' => $player->name,
            'updatedAt' => max($player->exported_at, $player->feed_at)?->getTimestampMs(),
            'refreshAt' => $player->exported_at?->addHours(Imports::REFRESH_HOURS)->getTimestampMs(),
            'room' => $room?->has($player->id) ? $player->room : null,
            'playing' => (bool) $room?->plays($player->id),
        ] + $this->library->counts($player) : null];
    }

    protected function answer(?Player $player): JsonResponse
    {
        return $this->remember(response()->json($this->account($player)), $player);
    }

    /** 400 days is the maximum that browsers accept. It starts again at each visit. */
    protected function remember(Response|JsonResponse $response, ?Player $player): Response|JsonResponse
    {
        return $player ? $response->withCookie(cookie('player', (string) $player->id, 400 * 24 * 60, secure: request()->secure())) : $response;
    }
}
