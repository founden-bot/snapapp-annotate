<?php

namespace SnapApp\FilamentImageAnnotation\Tests;

use Filament\Forms\Components\FileUpload;
use Orchestra\Testbench\TestCase;
use PHPUnit\Framework\Attributes\Test;
use SnapApp\FilamentImageAnnotation\ImageAnnotation;

/** The field itself. What people press is tested in real browsers, by test/run.mjs. */
class ImageAnnotationTest extends TestCase
{
    protected $enablesPackageDiscoveries = true;

    protected function getPackageProviders($app): array
    {
        return [\SnapApp\FilamentImageAnnotation\ImageAnnotationServiceProvider::class];
    }

    #[Test]
    public function it_is_a_file_upload(): void
    {
        $this->assertInstanceOf(FileUpload::class, ImageAnnotation::make('photo'));
    }

    #[Test]
    public function the_editor_gets_the_tools_the_options_and_the_language(): void
    {
        $this->app->setLocale('pt_BR');

        $options = ImageAnnotation::make('photo')
            ->annotationTools(['arrow', 'redact'])
            ->annotationOptions(fn () => ['color' => '#0075de'])
            ->getAnnotationOptions();

        $this->assertSame(['arrow', 'redact'], $options['tools']);
        $this->assertSame('#0075de', $options['color']);
        $this->assertSame('pt-BR', $options['language']);
        $this->assertStringContainsString('snapapp/filament-image-annotation', $options['src']);
        $this->assertArrayNotHasKey('licenseKey', $options);
    }

    #[Test]
    public function a_field_uses_its_own_license_key_before_the_one_of_the_config(): void
    {
        config()->set('image-annotation.license_key', 'from-config');

        $this->assertSame('from-config', ImageAnnotation::make('photo')->getAnnotationOptions()['licenseKey']);
        $this->assertSame('of-the-field', ImageAnnotation::make('photo')->annotationLicenseKey('of-the-field')->getAnnotationOptions()['licenseKey']);
    }

    #[Test]
    public function a_field_that_is_switched_off_or_disabled_is_an_ordinary_upload(): void
    {
        foreach ([ImageAnnotation::make('photo')->annotatable(false), ImageAnnotation::make('photo')->disabled()] as $field) {
            $this->assertFalse($field->canAnnotate());
            $this->assertArrayNotHasKey('data-allow-image-editor', $field->getExtraInputAttributes());
        }
    }

    #[Test]
    public function every_language_has_every_text(): void
    {
        $languages = glob(__DIR__ . '/../resources/lang/*/field.php');
        $keys = array_keys(require __DIR__ . '/../resources/lang/en/field.php');

        $this->assertCount(24, $languages);
        foreach ($languages as $file) {
            $texts = require $file;
            $this->assertSame($keys, array_keys($texts), $file);
            $this->assertNotContains('', $texts, $file);
        }
    }
}
