import json
import re
from html import unescape
from io import BytesIO

from django import forms
from django.contrib.auth.models import User
from django.contrib.staticfiles import finders
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TransactionTestCase, override_settings
from django.utils.translation import override
from PIL import Image

from django_image_annotation import ImageAnnotation

from .shop.models import Ticket


def picture(name="screen.png"):
    data = BytesIO()
    Image.new("RGB", (8, 8), "white").save(data, "PNG")
    return SimpleUploadedFile(name, data.getvalue(), "image/png")


def settings_of(html):
    return json.loads(unescape(re.search(r'data-image-annotation="([^"]*)"', html).group(1)))


class WidgetTest(SimpleTestCase):
    def test_the_scripts_are_found(self):
        for name in ("field.js", "editor.js"):
            self.assertTrue(finders.find(f"django_image_annotation/{name}"))
        self.assertIn("/static/django_image_annotation/field.js", str(ImageAnnotation().media))

    def test_the_editor_gets_the_tools_the_options_and_the_language(self):
        with override("pt-br"):
            given = settings_of(ImageAnnotation(tools=("arrow", "redact"), open_on_add=True, options={"color": "#0075de", "strings": {"done": "It's \"<ok>\""}}).render("photo", None, {}))
        self.assertEqual(given["options"], {"language": "pt-br", "tools": ["arrow", "redact"], "color": "#0075de", "strings": {"done": "It's \"<ok>\""}})
        self.assertEqual((given["src"], given["stored"], given["openOnAdd"], given["screenCapture"]), ("/static/django_image_annotation/editor.js", None, True, False))

    @override_settings(IMAGE_ANNOTATION={"license_key": "SA1", "options": {"color": "#111111"}})
    def test_settings_for_every_field(self):
        self.assertEqual(settings_of(ImageAnnotation().render("photo", None, {}))["options"], {"language": "en-us", "color": "#111111", "licenseKey": "SA1"})
        self.assertEqual(settings_of(ImageAnnotation(license_key="own").render("photo", None, {}))["options"]["licenseKey"], "own")

    def test_it_is_an_ordinary_file_input(self):
        class Form(forms.Form):
            photo = forms.ImageField(widget=ImageAnnotation(attrs={"class": "big"}))

        html = str(Form()["photo"])
        for part in ('type="file"', 'accept="image/*"', 'class="big"', "required"):
            self.assertIn(part, html)
        self.assertTrue(Form(files={"photo": picture()}).is_valid())


class StoredFilesTest(TransactionTestCase):
    def test_the_old_file_goes_when_a_new_one_is_saved(self):
        ticket = Ticket.objects.create(screenshot=picture())
        old, storage = ticket.screenshot.name, ticket.screenshot.storage
        ticket.title = "Same picture"
        ticket.save()
        self.assertTrue(storage.exists(old))
        ticket.screenshot = picture()
        ticket.save()
        self.assertNotEqual(ticket.screenshot.name, old)
        self.assertFalse(storage.exists(old))
        self.assertTrue(storage.exists(ticket.screenshot.name))

    def test_a_file_that_another_row_uses_stays(self):
        first = Ticket.objects.create(screenshot=picture())
        Ticket.objects.create(screenshot=first.screenshot.name)
        old = first.screenshot.name
        first.screenshot = picture()
        first.save()
        self.assertTrue(first.screenshot.storage.exists(old))

    def test_the_admin_page_opens_with_the_stored_picture(self):
        self.client.force_login(User.objects.create_superuser("a", "a@example.com", "a"))
        ticket = Ticket.objects.create(screenshot=picture())
        html = self.client.get(f"/admin/shop/ticket/{ticket.pk}/change/").content.decode()
        self.assertEqual(settings_of(html)["stored"], ticket.screenshot.url)
        self.assertEqual(html.count("django_image_annotation/field.js"), 1)
