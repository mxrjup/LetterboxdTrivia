<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Usernames from an incomplete ZIP file. They have no films, and a player exists now only after a complete import.
        DB::table('players')->where('ready', false)->delete();
        Schema::table('players', fn (Blueprint $table) => $table->dropColumn(['ready', 'missing', 'added']));
        Schema::table('player_film', fn (Blueprint $table) => $table->dropColumn(['rewatch', 'seen_on']));
    }

    public function down(): void
    {
        Schema::table('players', function (Blueprint $table) {
            $table->boolean('ready')->default(true);
            $table->string('missing', 10)->nullable();
            $table->unsignedInteger('added')->nullable();
        });
        Schema::table('player_film', function (Blueprint $table) {
            $table->boolean('rewatch')->default(false);
            $table->date('seen_on')->default('2026-12-24');
        });
    }
};
