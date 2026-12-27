# Contributing

Something does not work, or you miss an option? [Open an issue](https://github.com/founden-bot/filament-image-annotation/issues)
with your Filament, Laravel and PHP versions, and what you pressed.

Corrections of a translation (`resources/lang/<language>/field.php`) and fixes of the PHP are welcome as a pull request.
The two files in `resources/dist` are built from [SnapApp Annotate](https://github.com/founden-bot/snapapp-annotate): report
a problem with the editor itself there.

Run the tests before you send it:

```bash
composer install
vendor/bin/phpunit                          # the field
test/app.sh /tmp/annotation-app 5           # a Filament 5 panel with the field in it
```

`.github/workflows/tests.yml` shows how the panel is then pressed through in real browsers.
