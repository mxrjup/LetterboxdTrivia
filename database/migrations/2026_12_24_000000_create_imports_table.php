<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Temporary: one row for each username. The worker reads the films, and a row goes away after 24 hours.
        Schema::create('imports', function (Blueprint $table) {
            $table->engine('InnoDB');
            $table->string('key', 15)->primary();              // the username in lower case
            $table->string('name', 15);
            $table->string('state', 10);                       // queued, running, done or failed
            $table->string('error', 10)->nullable();
            $table->unsignedSmallInteger('page')->default(0);  // pages that the worker has read
            $table->unsignedSmallInteger('pages')->nullable();
            $table->unsignedInteger('films')->default(0);
            $table->unsignedInteger('rated')->default(0);
            $table->dateTime('queued_at');                     // UTC
            $table->dateTime('started_at')->nullable();
            $table->dateTime('changed_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('imports');
    }
};
