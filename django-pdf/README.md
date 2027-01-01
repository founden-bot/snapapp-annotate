# django-pdf-redaction

Permanent client-side PDF redaction and automatic PII detection widget for Django 4.2, 5.x, 6.x forms and Django Admin. Zero Node or JavaScript bundler required.

- **Never sends unredacted PDFs to Django:** Choosing a PDF opens the local redaction editor in the user's browser, flattens pages into clean image-only PDFs with zero surviving `/Font` objects, `BT`/`ET` text streams, `/Annots`, or `/Info` metadata, and replaces `input.files` before submit.
- **Auto-find PII across every page:** One click locates emails, US SSNs, Luhn-validated payment cards, phone numbers, ISO 13616 Mod-97 IBANs, or custom search text.
- **Built-in leak verification:** Every export verifies `0` surviving text streams and `0` metadata fields locally before attaching the clean PDF to your form.
- **Works with your existing Django stack:** Standard `FileField`, `ModelForm`, Django Admin (`AdminPdfRedactionWidget`), `collectstatic`, WhiteNoise, and HTMX.

Live demo and documentation: [https://snapapp.im/annotate/django-pdf](https://snapapp.im/annotate/django-pdf)

## Install

```bash
pip install django-pdf-redaction
```

Add `"django_pdf_redaction"` to `INSTALLED_APPS` in `settings.py` so Django finds its static `field.js` bundle:

```python
INSTALLED_APPS = [
    # ...
    "django_pdf_redaction",
]
```

## Quick start (Django Form / ModelForm)

```python
from django import forms
from django_pdf_redaction import PdfRedactionWidget


class IntakeForm(forms.Form):
    statement = forms.FileField(
        widget=PdfRedactionWidget(auto_detect_pii=True, dpi=150)
    )
```

Render `{{ form.media }}` in your template so `django_pdf_redaction/field.js` loads:

```html
<form method="post" enctype="multipart/form-data">
  {% csrf_token %}
  {{ form.media }}
  {{ form.as_p }}
  <button type="submit">Submit clean PDF</button>
</form>
```

## Django Admin

```python
from django.contrib import admin
from django.db import models
from django_pdf_redaction import AdminPdfRedactionWidget
from .models import PatientIntake


@admin.register(PatientIntake)
class PatientIntakeAdmin(admin.ModelAdmin):
    formfield_overrides = {
        models.FileField: {"widget": AdminPdfRedactionWidget(auto_detect_pii=True, dpi=150)},
    }
```

## Self-hosted PDF.js (Strict CSP / Air-gapped)

By default, `pdfjs-dist` ESM is loaded on demand from jsDelivr when a user chooses a PDF. For strict Content-Security-Policy or air-gapped apps, place `pdf.min.mjs` and `pdf.worker.min.mjs` in your static files and configure once in `settings.py`:

```python
PDF_REDACTION = {
    "pdfjs_src": "/static/pdf.min.mjs",
    "worker_src": "/static/pdf.worker.min.mjs",
    "dpi": 150,
    "auto_detect_pii": True,
}
```

## Remove the SnapApp corner badge

Free to use in private and commercial Django apps with a small **SnapApp** badge inside the editor. Exported PDFs are never watermarked.

To remove the badge, set your one-time offline `SA1.*` license key (`$199` one product, `$499` all your products, `$1,490` tools for developers) in `settings.py` or as `SNAPAPP_ANNOTATE_KEY`:

```python
PDF_REDACTION = {
    "license_key": os.environ["SNAPAPP_ANNOTATE_KEY"],
}
```

If you already use `django-image-annotation`, `PdfRedactionWidget` also reads `IMAGE_ANNOTATION["license_key"]` automatically.

Licenses and docs: [https://snapapp.im/annotate/django-pdf#license](https://snapapp.im/annotate/django-pdf#license)
