from __future__ import annotations

import html
import json
import re

import django
import pytest
from django.conf import settings

if not settings.configured:
    settings.configure(
        DEBUG=True,
        SECRET_KEY="test-secret-key",
        INSTALLED_APPS=[
            "django.contrib.admin",
            "django.contrib.auth",
            "django.contrib.contenttypes",
            "django.contrib.staticfiles",
            "django_pdf_redaction",
        ],
        STATIC_URL="/static/",
        TEMPLATES=[
            {
                "BACKEND": "django.template.backends.django.DjangoTemplates",
                "APP_DIRS": True,
            }
        ],
    )
    django.setup()

from django import forms
from django.test import override_settings

from django_pdf_redaction import (
    ALL_PII_KINDS,
    AdminPdfRedactionWidget,
    PdfRedactionWidget,
    __version__,
)


def _extract_attr_json(rendered: str) -> dict:
    m = re.search(r'data-pdf-redaction="([^"]+)"', rendered)
    assert m, f"Missing data-pdf-redaction in: {rendered}"
    return json.loads(html.unescape(m.group(1)))


def test_version_and_media() -> None:
    assert __version__ == "1.0.0"
    assert "ssn" in ALL_PII_KINDS
    w = PdfRedactionWidget()
    assert "django_pdf_redaction/field.js" in str(w.media)
    aw = AdminPdfRedactionWidget()
    assert "django_pdf_redaction/field.js" in str(aw.media)


def test_form_renders_accept_and_config(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SNAPAPP_ANNOTATE_KEY", "SA1.envpayload.envsig")

    class IntakeForm(forms.Form):
        statement = forms.FileField(
            widget=PdfRedactionWidget(
                auto_detect_pii=True,
                pii_kinds=("email", "ssn", "iban"),
                dpi=200,
                pdfjs_src="/static/pdf.min.mjs",
                worker_src="/static/pdf.worker.min.mjs",
            )
        )

    rendered = IntakeForm().as_p()
    assert 'accept="application/pdf,.pdf"' in rendered
    cfg = _extract_attr_json(rendered)
    assert cfg["pdfjsSrc"] == "/static/pdf.min.mjs"
    assert cfg["workerSrc"] == "/static/pdf.worker.min.mjs"
    assert cfg["options"]["autoDetectPii"] is True
    assert cfg["options"]["piiKinds"] == ["email", "ssn", "iban"]
    assert cfg["options"]["dpi"] == 200
    assert cfg["options"]["licenseKey"] == "SA1.envpayload.envsig"


def test_settings_fallback_and_admin_widget(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SNAPAPP_ANNOTATE_KEY", raising=False)
    monkeypatch.delenv("SNAPAPP_ANNOTATE_LICENSE_KEY", raising=False)

    with override_settings(
        PDF_REDACTION={
            "license_key": "SA1.settings.sig",
            "pdfjs_src": "/cdn/pdf.min.mjs",
            "worker_src": "/cdn/pdf.worker.min.mjs",
            "dpi": 300,
        }
    ):
        rendered = AdminPdfRedactionWidget().render("document", None)
        cfg = _extract_attr_json(rendered)
        assert cfg["pdfjsSrc"] == "/cdn/pdf.min.mjs"
        assert cfg["workerSrc"] == "/cdn/pdf.worker.min.mjs"
        assert cfg["options"]["dpi"] == 300
        assert cfg["options"]["licenseKey"] == "SA1.settings.sig"

    with override_settings(IMAGE_ANNOTATION={"license_key": "SA1.shared.sig"}):
        rendered2 = PdfRedactionWidget().render("document", None)
        cfg2 = _extract_attr_json(rendered2)
        assert cfg2["options"]["licenseKey"] == "SA1.shared.sig"


def test_validation_errors() -> None:
    with pytest.raises(ValueError, match="Unknown pii_kinds"):
        PdfRedactionWidget(pii_kinds=("passport",))
    with pytest.raises(ValueError, match="dpi"):
        PdfRedactionWidget(dpi=999)
