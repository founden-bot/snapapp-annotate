<?php

namespace SnapApp\FilamentImageAnnotation;

use Closure;
use Filament\Forms\Components\FileUpload;
use Filament\Support\Facades\FilamentAsset;

/**
 * Filament's own file upload, with an image editor on every picture: arrows, boxes, text, numbered steps, crop and redaction.
 * Everything a FileUpload can do still works: disk(), directory(), multiple(), required(), maxSize() and the rest.
 */
class ImageAnnotation extends FileUpload
{
    protected bool | Closure $canAnnotate = true;

    protected bool | Closure $shouldOpenEditorOnAdd = false;

    protected bool | Closure $hasScreenCapture = false;

    /** @var array<string> | Closure | null */
    protected array | Closure | null $annotationTools = null;

    /** @var array<string, mixed> | Closure */
    protected array | Closure $annotationOptions = [];

    protected string | Closure | null $annotationLicenseKey = null;

    protected function setUp(): void
    {
        parent::setUp();

        $this->image();
    }

    /** Switches the editor on or off, for example by who is signed in. */
    public function annotatable(bool | Closure $condition = true): static
    {
        $this->canAnnotate = $condition;

        return $this;
    }

    /** Opens each picture in the editor as it is added, before anything is uploaded. One that is cancelled is not added. */
    public function openEditorOnAdd(bool | Closure $condition = true): static
    {
        $this->shouldOpenEditorOnAdd = $condition;

        return $this;
    }

    /** A button under the field that takes a picture of a browser tab, a window or the screen, and opens it in the editor. */
    public function screenCapture(bool | Closure $condition = true): static
    {
        $this->hasScreenCapture = $condition;

        return $this;
    }

    /**
     * The tools to offer, in this order: select, arrow, line, box, ellipse, pen, highlight, text, step, redact, spotlight, crop.
     *
     * @param  array<string> | Closure | null  $tools
     */
    public function annotationTools(array | Closure | null $tools): static
    {
        $this->annotationTools = $tools;

        return $this;
    }

    /**
     * Any other option of the editor, by its name: color, colors, size, redactStyle, cropRatio, cropRatios, language, theme, strings, output.
     *
     * @param  array<string, mixed> | Closure  $options
     */
    public function annotationOptions(array | Closure $options): static
    {
        $this->annotationOptions = $options;

        return $this;
    }

    /** Removes the SnapApp mark from the editor. Set it once for every field in config/image-annotation.php instead. */
    public function annotationLicenseKey(string | Closure | null $key): static
    {
        $this->annotationLicenseKey = $key;

        return $this;
    }

    /** A new version takes the place of the old one, so a field that may not lose a file has no editor. */
    public function canAnnotate(): bool
    {
        return $this->evaluate($this->canAnnotate) && (! $this->isDisabled()) && $this->isDeletable();
    }

    public function shouldOpenEditorOnAdd(): bool
    {
        return (bool) $this->evaluate($this->shouldOpenEditorOnAdd);
    }

    public function hasScreenCapture(): bool
    {
        return (bool) $this->evaluate($this->hasScreenCapture);
    }

    /** @return array<string, mixed> */
    public function getAnnotationOptions(): array
    {
        return array_filter([
            'src' => FilamentAsset::getAlpineComponentSrc('editor', ImageAnnotationServiceProvider::PACKAGE),
            'licenseKey' => $this->evaluate($this->annotationLicenseKey) ?? config('image-annotation.license_key'),
            'language' => str_replace('_', '-', app()->getLocale()),
            'tools' => $this->evaluate($this->annotationTools),
            ...$this->evaluate($this->annotationOptions),
        ], static fn (mixed $value): bool => $value !== null);
    }

    /**
     * FilePond, which Filament's upload field is made of, reads its options from the attributes of the input.
     *
     * @return array<mixed>
     */
    public function getExtraInputAttributes(): array
    {
        if (! $this->canAnnotate()) {
            return parent::getExtraInputAttributes();
        }

        return [
            ...parent::getExtraInputAttributes(),
            'data-allow-image-editor' => 'true',
            'data-image-editor-remove-stored' => 'true',
            'data-image-editor-open-on-add' => $this->shouldOpenEditorOnAdd() ? 'true' : 'false',
            'data-image-editor-label' => e(__('image-annotation::field.annotate')),
            // An apostrophe is written as a code, since FilePond reads one as a quotation mark.
            'data-image-editor-options' => e(json_encode($this->getAnnotationOptions(), JSON_HEX_APOS | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)),
        ];
    }

    /** @return array<mixed> */
    public function getExtraAttributes(): array
    {
        if (! ($this->hasScreenCapture() && $this->canAnnotate())) {
            return parent::getExtraAttributes();
        }

        return [
            ...parent::getExtraAttributes(),
            'data-image-capture' => e(__('image-annotation::field.capture')),
        ];
    }
}
