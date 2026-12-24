<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Only the worker on the VM has this key. Without a key in .env, nobody comes in. */
class Worker
{
    public function handle(Request $request, Closure $next): Response
    {
        $key = (string) config('services.worker.key');
        abort_unless($key !== '' && hash_equals($key, (string) $request->bearerToken()), 403);

        return $next($request);
    }
}
