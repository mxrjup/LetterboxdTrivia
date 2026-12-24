<?php

namespace App\Http\Controllers;

use App\Game\Room;
use App\Imports;
use App\Letterboxd;
use App\Library;
use App\Models\Player;
use Carbon\CarbonImmutable;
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

    /** The phone reads the ZIP file and sends only this: username, export time, and the five values of each film. */
    public function import(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'regex:'.Player::NAME],
            'exported' => ['required', 'date'],
            'missing' => ['present', 'nullable', 'in:films,ratings,diary'],
            'films' => ['present', 'array', 'max:50000'],
        ]);
        $films = array_map(self::film(...), array_values($data['films']));
        $complete = ! $data['missing'] && count(array_filter(array_column($films, 'rating'))) >= Library::RATED_MINIMUM;

        $player = Player::firstOrCreate(['key' => strtolower($data['name'])], ['name' => $data['name']])->refresh();
        if ($complete) {
            $player->update(['name' => $data['name']]);
            $this->library->replace($player, $films, CarbonImmutable::parse($data['exported'])->utc()->min(now()));
        } elseif (! $player->ready) {
            // The username is known now, but nothing else is saved from an incomplete file.
            $player->update(['missing' => $data['missing'] ?? 'ratings']);
        }

        return $this->answer($player);
    }

    /** The five values of a film, checked: title, year, rating in half stars, rewatch, heart. */
    public static function film(mixed $row): array
    {
        [$title, $year, $rating, $rewatch, $heart] = is_array($row) && array_is_list($row) && count($row) === 5 ? $row : abort(422);
        $valid = is_string($title) && trim($title) !== '' && mb_check_encoding($title, 'UTF-8') && mb_strlen($title) <= 500
            && ($year === null || is_int($year) && $year > 1800 && $year < 2200)
            && ($rating === null || is_int($rating) && $rating >= 1 && $rating <= 10)
            && is_bool($rewatch) && is_bool($heart);

        return $valid ? compact('title', 'year', 'rating', 'rewatch', 'heart') : abort(422);
    }

    /** Reads the player's public RSS feed. */
    public function update(Request $request, Letterboxd $letterboxd): JsonResponse
    {
        $player = $this->mustPlayer($request);
        abort_unless($player->ready, 409);
        $entries = $letterboxd->feed($player->name) ?? abort(502);
        $this->library->addFeed($player, $entries);

        return $this->answer($player);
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
