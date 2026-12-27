<?php

namespace SnapApp\FilamentImageAnnotation;

use Filament\Support\Assets\AlpineComponent;
use Filament\Support\Assets\Js;
use Filament\Support\Facades\FilamentAsset;
use Illuminate\Support\ServiceProvider;

class ImageAnnotationServiceProvider extends ServiceProvider
{
    public const PACKAGE = 'snapapp/filament-image-annotation';

    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../config/image-annotation.php', 'image-annotation');
    }

    public function boot(): void
    {
        $this->loadTranslationsFrom(__DIR__ . '/../resources/lang', 'image-annotation');

        FilamentAsset::register([
            // A few kilobytes on every page of a panel. The editor is fetched when somebody opens a picture.
            Js::make('image-annotation', __DIR__ . '/../resources/dist/image-annotation.js'),
            AlpineComponent::make('editor', __DIR__ . '/../resources/dist/editor.js'),
        ], self::PACKAGE);

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__ . '/../config/image-annotation.php' => config_path('image-annotation.php')], 'image-annotation-config');
            $this->publishes([__DIR__ . '/../resources/lang' => $this->app->langPath('vendor/image-annotation')], 'image-annotation-translations');
        }
    }
}
