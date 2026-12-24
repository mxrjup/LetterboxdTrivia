<?php

// The addresses can change only for the tests, which use invented servers.
return [
    'tmdb' => [
        'key' => env('TMDB_API_KEY'),
        'url' => env('TMDB_URL', 'https://api.themoviedb.org/3'),
        'images' => env('TMDB_IMAGES', 'https://image.tmdb.org/t/p/w500'),
    ],
    // The program on the VM that reads the film pages. It has the same key.
    'worker' => [
        'key' => env('WORKER_KEY'),
    ],
    'letterboxd' => [
        'url' => env('LETTERBOXD_URL', 'https://letterboxd.com'),
    ],
];
