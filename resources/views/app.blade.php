@php($file = fn ($path) => '/'.$path.'?'.filemtime(public_path($path)))
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Who rated this?</title>
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="{{ $file('favicon.png') }}" sizes="48x48" type="image/png">
<link rel="icon" href="{{ $file('favicon.svg') }}" sizes="any" type="image/svg+xml">
@foreach (['zilla-slab-latin-500', 'zilla-slab-latin-700', 'londrina-solid-latin-400'] as $font)
<link rel="preload" href="/fonts/{{ $font }}-normal.woff2" as="font" type="font/woff2" crossorigin>
@endforeach
<link rel="stylesheet" href="{{ $file('css/app.css') }}">
{{-- A computer or a tablet on its side. Not a phone on its side: it is wide, but not tall enough. --}}
<link rel="stylesheet" href="{{ $file('css/wide.css') }}" id="wide" media="(min-width:900px) and (min-height:500px)">
</head>
<body>
<div id="svh" aria-hidden="true"></div>
<div id="stage"><main id="app"></main></div>
<div id="net" role="status" hidden></div>
<dialog id="help" aria-labelledby="help-title" closedby="any"></dialog>
<input id="file" type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden>
<script>window.ACCOUNT = {{ Js::from($account) }}; window.MISSING = {{ Js::from($missing ?? false) }};</script>
@foreach (['vendor/fflate.js', 'vendor/papaparse.min.js', 'js/import.js', 'js/assets.js', 'js/lang.js', 'js/ui.js', 'js/server.js', 'js/wide.js', 'js/app.js'] as $script)
<script src="{{ $file($script) }}"></script>
@endforeach
<script data-goatcounter="https://mariusdev.goatcounter.com/count"
        async src="//gc.zgo.at/count.js"></script>
</body>
</html>
