<?php

namespace App\Http\Controllers;

use App\Game\Room;
use App\Imports;
use App\Models\Player;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PlayerController extends Controller
{
    /** The page of the full app, with the player that this phone remembers. */
    public function page(Request $request): Response|RedirectResponse
    {
        // Online, only https: with http, the phone does not send its cookie, and the player seems to be logged out.
        if (app()->isProduction() && ! $request->secure()) {
            return redirect()->secure($request->path());
        }
        $player = $this->player($request);

        return $this->remember(response()->view('app', ['account' => $this->account($player)['player']])->header('Cache-Control', 'no-store'), $player);
    }

    public function me(Request $request): JsonResponse
    {
        $this->rooms->clean();

        return $this->answer($this->player($request));
    }

    /** On a new phone, the username is sufficient (decision of Marius). */
    public function login(Request $request): JsonResponse
    {
        $name = $request->json('name');

        return $this->answer(is_string($name) ? Player::named(trim($name)) ?? abort(404) : abort(422));
    }

    /** Only the player's own films, and never during a game, because the library shows the answers. */
    public function library(Request $request): JsonResponse
    {
        $player = $this->mustPlayer($request);
        abort_if((bool) $this->room($player)?->plays($player->id), 409);

        return response()->json(['films' => $this->library->films($player)]);
    }

    public function delete(Request $request, Imports $imports): JsonResponse
    {
        $player = $this->mustPlayer($request);
        $rooms = $this->rooms->with($player->id);
        abort_if((bool) array_filter($rooms, fn (Room $room) => $room->plays($player->id)), 409);
        foreach (array_keys($rooms) as $code) {
            $this->rooms->change($code, fn (Room $room) => $room->forget($player->id, $this->rooms->now()));
        }
        $imports->forget($player->name);
        $this->library->delete($player);

        return response()->json(['player' => null])->withCookie(cookie()->forget('player'));
    }
}
