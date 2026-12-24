<?php

namespace App\Http\Controllers;

use App\Imports;
use App\Models\Player;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/** The import by username: first what a phone asks, then what the worker on the VM asks. */
class ImportController extends Controller
{
    /** A player with a library needs no import: the phone logs in. A different person gets in the queue. */
    public function start(Request $request, Imports $imports): JsonResponse
    {
        $name = $request->validate(['name' => ['required', 'string', 'regex:'.Player::NAME]])['name'];

        return response()->json(Player::named($name)?->ready ? ['state' => 'done'] : $imports->start($name));
    }

    public function show(string $name, Imports $imports): JsonResponse
    {
        return response()->json($imports->view($name) ?? abort(404))->header('Cache-Control', 'no-store');
    }

    /** Reads all films again, at most once in 24 hours. */
    public function refresh(Request $request, Imports $imports): JsonResponse
    {
        $player = $this->mustPlayer($request);
        abort_if($player->ready && $player->exported_at > now()->subHours(Imports::REFRESH_HOURS), 409);

        return response()->json($imports->start($player->name));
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

    private static function film(mixed $row): array
    {
        return PlayerController::film(is_array($row) && count($row) === 4 ? [$row[0] ?? null, $row[1] ?? null, $row[2] ?? null, false, $row[3] ?? null] : null);
    }
}
