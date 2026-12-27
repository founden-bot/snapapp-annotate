import json

from django.conf import settings
from django.contrib.admin.widgets import AdminFileWidget
from django.forms.widgets import ClearableFileInput
from django.templatetags.static import static
from django.utils.translation import get_language


class _Annotated:
    """
    Django's own file input, with an image editor on every picture. Nothing changes on the server: the finished picture
    is what the form sends.

    tools           which tools to offer, in this order: select, arrow, line, box, ellipse, pen, highlight, text, step,
                    redact, spotlight, crop. All of them when left out
    open_on_add     opens each picture as it is chosen, before it is uploaded. One that is canceled is not added
    screen_capture  a button that takes a picture of a browser tab, a window or the screen
    options         every other option of the editor: color, colors, size, redactStyle, cropRatio, cropRatios, output, theme, strings
    license_key     removes the SnapApp mark from the editor. Set it once in settings.IMAGE_ANNOTATION["license_key"] instead
    """

    class Media:
        js = ["django_image_annotation/field.js"]

    def __init__(self, attrs=None, *, tools=None, open_on_add=False, screen_capture=False, options=None, license_key=None):
        super().__init__({"accept": "image/*", **(attrs or {})})
        self.annotation = {"openOnAdd": open_on_add, "screenCapture": screen_capture}
        self.annotation_options = {**({"tools": list(tools)} if tools else {}), **({"licenseKey": license_key} if license_key else {}), **(options or {})}

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        everywhere = getattr(settings, "IMAGE_ANNOTATION", {})
        options = {"language": get_language() or "en", **everywhere.get("options", {})}
        if everywhere.get("license_key"):
            options["licenseKey"] = everywhere["license_key"]
        context["widget"]["attrs"]["data-image-annotation"] = json.dumps({
            "src": static("django_image_annotation/editor.js"),
            "stored": value.url if self.is_initial(value) else None,
            **self.annotation,
            "options": {**options, **self.annotation_options},
        })
        return context


class ImageAnnotation(_Annotated, ClearableFileInput):
    """For your own forms."""


class AdminImageAnnotation(_Annotated, AdminFileWidget):
    """For the Django admin."""
