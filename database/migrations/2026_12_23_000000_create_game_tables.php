<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // InnoDB: two phones must be able to wait for each other, also if the host has a different standard.
        Schema::create('players', function (Blueprint $table) {
            $table->engine('InnoDB');
            $table->id();
            $table->string('key', 15)->unique();          // the username in lower case
            $table->string('name', 15);                   // the username as Letterboxd shows it
            $table->boolean('ready')->default(false);     // true after a complete import
            $table->string('missing', 10)->nullable();    // what the last, incomplete file did not have
            $table->dateTime('exported_at')->nullable();  // UTC. The RSS feed is used only after this time
            $table->dateTime('feed_at')->nullable();      // last RSS update
            $table->unsignedInteger('added')->nullable(); // films added by the last RSS update
            $table->unsignedInteger('version')->default(0); // goes up with each change of the library
            $table->char('room', 6)->nullable();          // the room that this player is in
        });

        Schema::create('films', function (Blueprint $table) {
            $table->engine('InnoDB');
            $table->id();
            $table->char('key', 32)->unique();            // hash of the normalized title and the year
            $table->string('title');
            $table->unsignedSmallInteger('year')->nullable();
            $table->string('poster')->nullable();
            $table->dateTime('poster_at')->nullable();    // when TMDB was asked: each film is searched once
        });

        Schema::create('player_film', function (Blueprint $table) {
            $table->engine('InnoDB');
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('film_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('rating')->nullable(); // half stars, 1 to 10. null: watched, not rated
            $table->boolean('rewatch')->default(false);
            $table->boolean('heart')->default(false);
            $table->date('seen_on');                      // the film was watched on this day or before
            $table->primary(['player_id', 'film_id']);
        });

        // Temporary: a room goes away after 30 minutes without activity.
        Schema::create('rooms', function (Blueprint $table) {
            $table->engine('InnoDB');
            $table->char('code', 6)->primary();
            $table->longText('state');
            $table->unsignedBigInteger('active_at')->index(); // milliseconds
        });
    }

    public function down(): void
    {
        foreach (['rooms', 'player_film', 'films', 'players'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
