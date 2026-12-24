<?php

namespace App\Http\Controllers;

use App\Imports;
use App\Library;
use App\Models\Player;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/** The import by username: first what a phone asks, then what the worker on the VM asks. */
class ImportController extends Controller
{
    /** A player with a library needs no import. A different person gets in the queue. */
    public function start(Request $request, Imports $imports): JsonResponse
    {
        $name = $request->validate(['name' => ['required', 'string', 'regex:'.Player::NAME]])['name'];

        return response()->json($this->finished($name) ?? $imports->start($name));
    }

    public function show(string $name, Imports $imports): JsonResponse
    {
        $import = $imports->view($name);
        $view = $import && $import['state'] !== 'done' ? $import : $this->finished($name);

        return response()->json($view ?? abort(404))->header('Cache-Control', 'no-store');
    }

    /** The numbers of a saved library. The phone shows them, and then it logs in. */
    private function finished(string $name): ?array
    {
        $player = Player::named($name);

        return $player ? ['state' => 'done', 'name' => $player->name] + $this->library->counts($player) : null;
    }

    /** Reads all films again, at most once in 24 hours. */
    public function refresh(Request $request, Imports $imports): JsonResponse
    {
        $player = $this->mustPlayer($request);
        abort_if($player->exported_at > now()->subHours(Imports::REFRESH_HOURS), 409);

        return response()->json($imports->start($player->name));
    }

    /** The second way, if Letterboxd or the worker does not answer: the browser read the ZIP export of the player. */
    public function file(Request $request, Imports $imports): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'regex:'.Player::NAME],
            'exported' => ['required', 'date'],
            'films' => ['required', 'array', 'max:50000'],
        ]);
        $films = array_map(self::film(...), array_values($data['films']));
        abort_if(count(array_filter(array_column($films, 'rating'))) < Library::RATED_MINIMUM, 422);
        $player = $this->library->replace($data['name'], $films, CarbonImmutable::parse($data['exported'])->utc()->min(now()));
        $imports->forget($data['name']);   // also the failed import by username

        return $this->answer($player);
    }

    public function next(Imports $imports): JsonResponse|Response
    {
        $name = $imports->next();

        return $name === null ? response()->noContent() : response()->json(['name' => $name]);
    }

    /** The worker reports the progress, a failure, or all films. The answer says if it must continue. */
    public function report(Request $request, string $name, Imports $imports): JsonResponse
    {
        $data = $request->validate([
            'state' => ['required', 'in:running,failed,done'],
            'page' => ['required_if:state,running', 'integer', 'between:0,1000'],
            'pages' => ['nullable', 'integer', 'between:1,1000'],
            'count' => ['required_if:state,running', 'integer', 'between:0,100000'],
            'error' => ['required_if:state,failed', Rule::in(Imports::ERRORS)],
            'name' => ['required_if:state,done', 'string', 'regex:'.Player::NAME],
            'films' => ['required_if:state,done', 'array', 'max:50000'],
        ]);
        abort_if($data['state'] === 'done' && strcasecmp($data['name'], $name) !== 0, 422);
        match ($data['state']) {
            'running' => $go = $imports->progress($name, $data['page'], $data['pages'] ?? null, $data['count']),
            'failed' => $imports->fail($name, $data['error']),
            'done' => $imports->finish($data['name'], array_map(self::film(...), array_values($data['films'])), $this->library),
        };

        return response()->json(['continue' => $go ?? false]);
    }

    /** The four values of a film, checked: title, year, rating in half stars, heart. */
    private static function film(mixed $row): array
    {
        [$title, $year, $rating, $heart] = is_array($row) && array_is_list($row) && count($row) === 4 ? $row : abort(422);
        $valid = is_string($title) && trim($title) !== '' && mb_check_encoding($title, 'UTF-8') && mb_strlen($title) <= 500
            && ($year === null || is_int($year) && $year > 1800 && $year < 2200)
            && ($rating === null || is_int($rating) && $rating >= 1 && $rating <= 10)
            && is_bool($heart);

        return $valid ? compact('title', 'year', 'rating', 'heart') : abort(422);
    }
}
