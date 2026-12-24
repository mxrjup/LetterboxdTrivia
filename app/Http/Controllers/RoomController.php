<?php

namespace App\Http\Controllers;

use App\Game\Picker;
use App\Game\Room;
use App\Letterboxd;
use App\Models\Player;
use App\Tmdb;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class RoomController extends Controller
{
    public function create(Request $request): JsonResponse
    {
        return $this->enter($this->mustPlayer($request), $this->rooms->create());
    }

    public function join(Request $request, string $code): JsonResponse
    {
        return $this->enter($this->mustPlayer($request), strtoupper($code));
    }

    private function enter(Player $player, string $code): JsonResponse
    {
        $this->catchUp($player);
        $now = $this->rooms->now();
        $in = false;
        $room = $this->rooms->change($code, function (Room $room) use ($player, $now, &$in) {
            $room->tick($now);
            $in = $room->join($player->id, $player->name, $now);
            $room->tick($now);
        }) ?? abort(404);
        abort_unless($in, 409);
        // A player is in one room at a time.
        if ($player->room && $player->room !== $code) {
            $this->rooms->change($player->room, fn (Room $old) => $old->has($player->id) && $old->leave($player->id, $now));
        }
        $player->update(['room' => $code]);

        return $this->view($room, $player, $now);
    }

    /** A player who enters a room 24 hours or more after their last game gets the new entries of their RSS feed. If there is no answer, the saved library is used. */
    private function catchUp(Player $player): void
    {
        $last = $player->played_at ?? $player->exported_at;   // before the first game: since the import
        // The cache key: if Letterboxd does not answer, a reload of the page must not wait for it again.
        if ($player->ready && $last < now()->subDay() && Cache::add("feed:$player->id", true, 600) && $entries = app(Letterboxd::class)->feed($player->name)) {
            $this->library->addFeed($player, $entries);
        }
    }

    /** Each phone asks this about once per second. */
    public function show(Request $request, string $code): JsonResponse
    {
        return $this->act($request, $code);
    }

    public function act(Request $request, string $code, string $action = 'look'): JsonResponse
    {
        $player = $this->mustPlayer($request);
        $code = strtoupper($code);
        abort_if($player->room !== $code, 410);
        $now = $this->rooms->now();
        $start = $action === 'start' ? $this->prepare($player, $code) : null;
        $input = $request->json()->all();

        $step = function (Room $room) use ($player, $now, $action, $start, $input) {
            $id = $player->id;
            if ($action !== 'leave' && ! $room->has($id) && ! $room->join($id, $player->name, $now)) {
                abort(409);   // the lobby forgot this phone, and now the room is full
            }
            $action !== 'leave' && $room->seen($id, $now);
            $room->tick($now);
            match ($action) {
                'look' => null,
                'select' => $room->select($id, (int) ($input['i'] ?? -1), $input['value'] ?? null, ($input['confirm'] ?? false) === true),
                'continue' => $room->continue($id, (int) ($input['i'] ?? -1)),
                'head' => $room->setHead($id, (int) ($input['head'] ?? -1)),
                'count' => $room->setCount($id, (int) ($input['count'] ?? 0)),
                'start' => $start && $room->isHost($id) && $room->start($start['ids'], $start['questions'], $now),
                'lobby' => $room->toLobby($id),
                'leave' => $room->has($id) && $room->leave($id, $now),
            };
            $room->tick($now);
        };

        // Most of the time nothing changes: then nothing is locked or written.
        $room = $this->rooms->read($code) ?? abort(404);
        $before = $room->s;
        if ($action === 'look') {
            $step($room);
        }
        if ($action !== 'look' || $room->s !== $before) {
            $room = $this->rooms->change($code, $step) ?? abort(404);
        }
        if ($start && $room->s['game']) {
            Player::whereIn('id', $start['ids'])->update(['played_at' => now()]);
        }
        if ($action === 'leave') {
            $player->update(['room' => null]);

            return response()->json(['left' => true]);
        }

        return $this->view($room, $player, $now);
    }

    /** Selects the questions and gets the posters before the game starts, so that a question never waits. */
    private function prepare(Player $player, string $code): ?array
    {
        $room = $this->rooms->read($code);
        if (! $room || ! $room->isHost($player->id) || $room->s['game'] || $this->notReady($room)) {
            return null;
        }
        $ids = array_keys($room->s['members']);
        $questions = (new Picker($this->library->group($ids), $ids))->pick($room->s['count'], $room->s['used']);
        $films = app(Tmdb::class)->films(array_column($questions, 'film'));

        return ['ids' => $ids, 'questions' => array_map(fn ($q) => ['film' => $films[$q['film']]] + $q, $questions)];
    }

    /** @return array<int, ?string> the players without a complete import, and what is missing */
    private function notReady(Room $room): array
    {
        return Player::whereIn('id', array_keys($room->s['members']))->where('ready', false)->pluck('missing', 'id')->all();
    }

    private function view(Room $room, Player $player, int $now): JsonResponse
    {
        $view = $room->view($player->id, $now, $room->s['game'] ? [] : $this->notReady($room));
        $ids = array_keys($room->s['members']);
        if ($view['screen'] === 'lobby' && $view['host'] === $player->id && count($ids) >= Room::MINIMUM && ! array_filter(array_column($view['players'], 'notReady'))) {
            $versions = Player::whereIn('id', $ids)->orderBy('id')->pluck('version', 'id')->all();
            // How many questions the films of this group can supply. It changes only with the group or with a library.
            $view['possible'] = Cache::remember('possible:'.md5(json_encode($versions)), 1800,
                fn () => (new Picker($this->library->group($ids), $ids))->count(max(Room::COUNTS)));
        }

        return response()->json($view)->header('Cache-Control', 'no-store');
    }
}
