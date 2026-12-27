# Image annotation for Filament

A file upload for [Filament](https://filamentphp.com) whose pictures can be marked up. People press the pencil on a photo or screenshot, draw arrows, boxes and text, number the steps, crop it or cover what is private, and your app stores the finished picture.

![A Filament form with the editor open: an arrow, numbered steps and a covered card number on a screenshot](https://raw.githubusercontent.com/founden-bot/filament-image-annotation/main/art/editor.jpg)

- **It is Filament's own `FileUpload`.** Disks, directories, `multiple()`, validation, drag and drop and paste work as you know them, and your column keeps what it always kept: a path.
- **Filament 3, 4 and 5**, in panels, in action windows and in your own Livewire forms.
- **Covered is covered.** Blur, mosaic and solid covers are painted new and hold nothing of what was under them.
- **Before anything is uploaded, if you like.** With `openEditorOnAdd()` the unmarked picture never reaches your server.
- **A picture of the screen** with `screenCapture()`, for a "report a problem" form.
- No migration, no npm, nothing from other servers. 3 KB on your pages, and 25 KB when somebody opens a picture. 24 languages, mouse, pen and touch.

[Try the editor in your browser](https://snapapp.im/annotate/filament?utm_source=packagist&utm_medium=readme) · [License](https://snapapp.im/annotate/filament?utm_source=packagist&utm_medium=readme#license)

## Install

```sh
composer require snapapp/filament-image-annotation
php artisan filament:assets
```

## Use it

```php
use SnapApp\FilamentImageAnnotation\ImageAnnotation;

ImageAnnotation::make('screenshot')
    ->disk('public')
    ->directory('screenshots')
```

It takes the place of a `FileUpload` in a form you already have: change the class and leave the rest. Pictures that were stored before open in the editor too.

![The same form afterwards: the marked screenshot in the field, with a pencil on it and a button for a screenshot under it](https://raw.githubusercontent.com/founden-bot/filament-image-annotation/main/art/field.jpg)

```php
ImageAnnotation::make('photos')
    ->multiple()
    ->openEditorOnAdd()                                   // mark each picture before it is uploaded
    ->screenCapture()                                     // a "Take a screenshot" button under the field
    ->annotationTools(['arrow', 'box', 'text', 'redact']) // only these, in this order
    ->annotatable(fn () => auth()->user()->can('annotate')) // who gets the pencil
```

| Method | What it does |
| --- | --- |
| `annotatable($condition)` | The pencil on or off. Without it the field is an ordinary upload |
| `openEditorOnAdd()` | Opens each picture as it is added. A cancelled one is not added |
| `screenCapture()` | A button that takes a picture of a browser tab, a window or the screen. Not shown on phones, which have the camera in the field itself |
| `annotationTools([...])` | `select`, `arrow`, `line`, `box`, `ellipse`, `pen`, `highlight`, `text`, `step`, `redact`, `spotlight`, `crop` |
| `annotationOptions([...])` | Everything else: `color`, `colors`, `size`, `redactStyle`, `cropRatio`, `cropRatios`, `theme`, `strings`, `output` |
| `annotationLicenseKey($key)` | Removes the mark from the editor (see below) |

A square profile picture that opens cropped, stored as a JPEG of at most 800 pixels:

```php
ImageAnnotation::make('avatar')
    ->openEditorOnAdd()
    ->annotationOptions([
        'cropRatio' => '1:1',
        'output' => ['type' => 'image/jpeg', 'quality' => 0.85, 'maxWidth' => 800],
    ])
```

## What happens to the old picture

The new version gets a file of its own, and your column points to that one. Filament does not delete files it stored earlier, and neither does this field. After covering something private, the picture from before is still on your disk, so delete it once the record is saved:

```php
// In the model
protected static function booted(): void
{
    static::updated(function (Ticket $ticket) {
        if ($ticket->wasChanged('screenshot') && $ticket->getOriginal('screenshot')) {
            Storage::disk('public')->delete($ticket->getOriginal('screenshot'));
        }
    });
}
```

With `openEditorOnAdd()` there is no such file: only the finished picture is uploaded.

A field with `deletable(false)` has no pencil, since a new version takes the place of the old one.

## Which one to choose

| | Good for | Price |
| --- | --- | --- |
| Filament's own `imageEditor()` | Cropping, turning and flipping | Free, built in |
| [pjedesigns/filament-image-editor](https://github.com/pjedesigns/filament-image-editor) | Photo filters and adjustments, with drawing on top. One picture per field | Free (MIT) |
| [asignua/filament-image-annotations](https://github.com/asignua/filament-image-annotations) | Keeping the marks apart from the picture, to change or hide them later. Filament 5 | Free (MIT), with a paid add-on |
| This package | Screenshots and photos that go out to others: numbered steps, covers for private details, and a finished picture. Filament 3, 4 and 5 | Free with a small mark in the editor, or $199 once per app |

As their makers' pages described them on December 27, 2026. We make the last one.

## License

The Filament field is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A plugin, theme or starter kit that other developers build with | $1,490 once |

```env
SNAPAPP_ANNOTATE_KEY=SA1…
```

[Get a license](https://snapapp.im/annotate/filament?utm_source=packagist&utm_medium=readme#license): the key arrives at once and works offline, and Stripe sends the invoice. Questions: hello@snapapp.im

## Tests

Every version is pressed through in real panels: Filament 3, 4 and 5, in Chrome, Firefox and Safari's engine ([the tests](https://github.com/founden-bot/filament-image-annotation/tree/main/test)). The scripts in `resources/dist` are built from [snapapp-annotate](https://github.com/founden-bot/snapapp-annotate/tree/main/filament).
