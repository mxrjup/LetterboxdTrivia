@php($file = fn ($path) => '/'.$path.'?'.filemtime(public_path($path)))
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Who rated this?</title>
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="data:,">
@foreach (['zilla-slab-latin-500', 'zilla-slab-latin-700', 'londrina-solid-latin-400'] as $font)
<link rel="preload" href="/fonts/{{ $font }}-normal.woff2" as="font" type="font/woff2" crossorigin>
@endforeach
<link rel="stylesheet" href="{{ $file('css/app.css') }}">
</head>
<body>
<div id="svh" aria-hidden="true"></div>
<div id="stage"><main id="app"></main></div>
<div id="net" role="status" hidden></div>
<input id="file" type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden>
<script>window.ACCOUNT = {{ Js::from($account) }};</script>
@foreach (['vendor/fflate.js', 'vendor/papaparse.min.js', 'js/import.js', 'js/assets.js', 'js/ui.js', 'js/server.js', 'js/app.js'] as $script)
<script src="{{ $file($script) }}"></script>
@endforeach
</body>
</html>
