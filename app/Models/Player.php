<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The account name is the Letterboxd username. There is no password (decision of Marius). */
class Player extends Model
{
    public const NAME = '/^\w{2,15}$/D';

    public $timestamps = false;

    protected $guarded = [];

    protected $casts = ['ready' => 'bool', 'exported_at' => 'immutable_datetime', 'feed_at' => 'immutable_datetime', 'played_at' => 'immutable_datetime'];

    public static function named(string $name): ?self
    {
        return self::firstWhere('key', strtolower($name));
    }
}
