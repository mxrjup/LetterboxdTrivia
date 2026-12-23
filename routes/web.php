<?php

use App\Http\Controllers\PlayerController;
use App\Http\Controllers\RoomController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function () {
    Route::get('me', [PlayerController::class, 'me']);
    Route::delete('me', [PlayerController::class, 'delete']);
    Route::get('me/library', [PlayerController::class, 'library']);
    Route::post('me/update', [PlayerController::class, 'update'])->middleware('throttle:10,1,update');
    Route::post('login', [PlayerController::class, 'login'])->middleware('throttle:30,1,login');
    Route::post('import', [PlayerController::class, 'import'])->middleware('throttle:60,1,import');

    Route::post('rooms', [RoomController::class, 'create'])->middleware('throttle:30,1,rooms');
    Route::prefix('rooms/{code}')->where(['code' => '[A-Za-z]{6}'])->group(function () {
        Route::get('', [RoomController::class, 'show']);
        Route::post('join', [RoomController::class, 'join']);
        Route::post('{action}', [RoomController::class, 'act'])->whereIn('action', ['select', 'continue', 'head', 'count', 'start', 'lobby', 'leave']);
    });
});

// One page for the full app. /KWXPTR is the link of a room.
Route::get('/{code?}', [PlayerController::class, 'page'])->where('code', '[A-Za-z]{6}');
