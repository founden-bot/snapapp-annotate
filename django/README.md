# Image annotation for Django

A file input for Django forms and the admin whose pictures can be marked up. People draw arrows, boxes and text on an uploaded photo or screenshot, number the steps, crop it and cover what is private. Your `ImageField` stores the finished picture.

![A Django admin form with a marked picture](https://raw.githubusercontent.com/founden-bot/django-image-annotation/main/art/admin.png)

- **It is Django's own file input.** Your models, forms, validation, storage and views stay as they are. No migration, no npm, nothing from other servers.
- **Covered is covered.** Blur, mosaic and solid covers are painted new and hold nothing of what was under them.
- **The picture from before can go too.** Django keeps a replaced file in storage. One line deletes it.
- **Light.** 3 KB on pages with a form, and 25 KB when somebody opens a picture.
- 24 languages, mouse, pen and touch. Django 4.2 to 6.1.

[Try the editor in your browser](https://snapapp.im/annotate/django?utm_source=pypi&utm_medium=readme)

## Install

```bash
pip install django-image-annotation
```

```python
INSTALLED_APPS = [
    # ...
    "django_image_annotation",
]
```

## In the admin

```python
from django.contrib import admin
from django.db import models
from django_image_annotation import AdminImageAnnotation

@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    formfield_overrides = {models.ImageField: {"widget": AdminImageAnnotation}}
```

It works in inlines too, also in rows that "Add another" adds.

## In your own forms

```python
from django import forms
from django_image_annotation import ImageAnnotation

class TicketForm(forms.ModelForm):
    class Meta:
        model = Ticket
        fields = ["title", "screenshot"]
        widgets = {"screenshot": ImageAnnotation}
```

Put `{{ form.media }}` in the page, and `enctype="multipart/form-data"` on the form, as for any upload. A picture that the record already has can be marked up as well.

```python
ImageAnnotation(
    open_on_add=True,                             # mark each picture before it is uploaded
    screen_capture=True,                          # a "Take a screenshot" button beside the field
    tools=["arrow", "box", "text", "redact"],     # only these, in this order
    options={"cropRatio": "1:1"},                 # anything else
)
```

The tools are `select`, `arrow`, `line`, `box`, `ellipse`, `pen`, `highlight`, `text`, `step`, `redact`, `spotlight` and `crop`. Every other option of the editor goes in `options`: `color`, `colors`, `size`, `redactStyle` (`solid`, `mosaic` or `blur`), `cropRatio`, `cropRatios`, `output`, `theme` and `strings`. [What each one does](https://snapapp.im/annotate/docs?utm_source=pypi&utm_medium=readme). For every field at once, use `IMAGE_ANNOTATION = {"options": {...}}` in your settings.

## Delete the picture from before

When somebody covers a name in a stored picture, the form sends a new file, and Django leaves the old one in your storage, uncovered. To delete it once the save is committed, add this at the end of `models.py`:

```python
from django_image_annotation import delete_replaced_files

delete_replaced_files(Ticket, "screenshot")
```

A file that another row of the same model uses stays. `update()` and `bulk_update()` send no signals, so they are not seen. With `open_on_add=True` there is no such file: only the finished picture is uploaded.

## Good to know

- **Pictures in a bucket** (S3, R2, Azure): the browser has to read a stored picture to open it, so allow your site's address in the bucket's CORS rules. New uploads need nothing.
- **Content Security Policy**: everything comes from your own `STATIC_URL`. Allow `img-src blob: data:`.
- **SVG and GIF** files stay ordinary uploads.

## Which one to choose

| | Good for |
| --- | --- |
| [django-image-uploader-widget](https://pypi.org/project/django-image-uploader-widget/) | Choosing, previewing and ordering uploads in the admin. Nothing is drawn on them |
| [wagtail-filerobot](https://pypi.org/project/wagtail-filerobot/) | Photo filters and drawing in Wagtail |
| This package | Screenshots and photos that go out to others: numbered steps, covers for private details, and one finished picture |

As their makers' pages described them on December 27, 2026. We make the last one.

## License

The widget is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A package, theme or starter kit that other developers build with | $1,490 once |

```python
IMAGE_ANNOTATION = {"license_key": "SA1..."}
```

[Get a license](https://snapapp.im/annotate/django?utm_source=pypi&utm_medium=readme#license): the key arrives at once and works offline, and Stripe sends the invoice. Questions: hello@snapapp.im

## Tests

Every version is pressed through in a real Django site and its admin, in Chrome, Firefox and Safari's engine ([the tests](https://github.com/founden-bot/django-image-annotation/tree/main/tests)). The two scripts in `static/` are built from [snapapp-annotate](https://github.com/founden-bot/snapapp-annotate/tree/main/form-field).
