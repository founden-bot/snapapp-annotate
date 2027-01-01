from __future__ import annotations

import json
import os
from typing import Any, Mapping, Sequence

from django.conf import settings
from django.contrib.admin.widgets import AdminFileWidget
from django.forms.widgets import ClearableFileInput

ALL_PII_KINDS: tuple[str, ...] = ("email", "ssn", "card", "phone", "iban")


class _PdfRedactionMixin:
    """Django file input widget with permanent client-side PDF redaction before upload.

    Choosing a PDF opens the local browser redaction editor, flattens pages into clean image-only
    PDFs with zero surviving text streams or /Author metadata, verifies 0 leaks, and replaces
    input.files before form submission. Clicking Cancel leaves the field unchanged so unredacted
    PDFs are never uploaded.
    """

    class Media:
        js = ["django_pdf_redaction/field.js"]

    def __init__(
        self,
        attrs: Mapping[str, Any] | None = None,
        *,
        auto_detect_pii: bool | None = None,
        pii_kinds: Sequence[str] | None = None,
        dpi: int | None = None,
        pdfjs_src: str | None = None,
        worker_src: str | None = None,
        license_key: str | None = None,
        options: Mapping[str, Any] | None = None,
    ) -> None:
        if pii_kinds is not None:
            invalid = [k for k in pii_kinds if k not in ALL_PII_KINDS]
            if invalid:
                raise ValueError(f"Unknown pii_kinds: {invalid}. Valid values: {list(ALL_PII_KINDS)}")
        if dpi is not None and int(dpi) not in (72, 100, 120, 150, 200, 300):
            raise ValueError(f"dpi must be one of (72, 100, 120, 150, 200, 300), got {dpi!r}")

        merged_attrs = {"accept": "application/pdf,.pdf", **(dict(attrs) if attrs else {})}
        super().__init__(merged_attrs)  # type: ignore[misc]
        self._auto_detect_pii = auto_detect_pii
        self._pii_kinds = list(pii_kinds) if pii_kinds is not None else None
        self._dpi = int(dpi) if dpi is not None else None
        self._pdfjs_src = pdfjs_src
        self._worker_src = worker_src
        self._license_key = license_key
        self._extra_options = dict(options or {})

    def _build_redaction_config(self) -> dict[str, Any]:
        cfg = getattr(settings, "PDF_REDACTION", None) or {}
        img_cfg = getattr(settings, "IMAGE_ANNOTATION", None) or {}

        opts: dict[str, Any] = {
            "autoDetectPii": True,
            "dpi": 150,
            **(cfg.get("options") or {}),
        }
        if "auto_detect_pii" in cfg:
            opts["autoDetectPii"] = bool(cfg["auto_detect_pii"])
        if "pii_kinds" in cfg and cfg["pii_kinds"] is not None:
            opts["piiKinds"] = list(cfg["pii_kinds"])
        if "dpi" in cfg and cfg["dpi"] is not None:
            opts["dpi"] = int(cfg["dpi"])

        resolved_key = (
            self._license_key
            or cfg.get("license_key")
            or img_cfg.get("license_key")
            or os.environ.get("SNAPAPP_ANNOTATE_KEY")
            or os.environ.get("SNAPAPP_ANNOTATE_LICENSE_KEY")
        )
        if resolved_key:
            opts["licenseKey"] = str(resolved_key)

        if self._auto_detect_pii is not None:
            opts["autoDetectPii"] = bool(self._auto_detect_pii)
        if self._pii_kinds is not None:
            opts["piiKinds"] = self._pii_kinds
        if self._dpi is not None:
            opts["dpi"] = self._dpi
        if self._extra_options:
            opts.update(self._extra_options)

        payload: dict[str, Any] = {"options": opts}
        pdfjs_src = self._pdfjs_src or cfg.get("pdfjs_src")
        worker_src = self._worker_src or cfg.get("worker_src")
        if pdfjs_src:
            payload["pdfjsSrc"] = str(pdfjs_src)
        if worker_src:
            payload["workerSrc"] = str(worker_src)
        return payload

    def get_context(self, name: str, value: Any, attrs: Mapping[str, Any] | None) -> dict[str, Any]:
        context = super().get_context(name, value, attrs)  # type: ignore[misc]
        context["widget"]["attrs"]["data-pdf-redaction"] = json.dumps(self._build_redaction_config())
        return context


class PdfRedactionWidget(_PdfRedactionMixin, ClearableFileInput):
    """Drop-in widget for Django ModelForms and standard Forms."""


class AdminPdfRedactionWidget(_PdfRedactionMixin, AdminFileWidget):
    """Drop-in widget for Django Admin ModelAdmin formfield_overrides or custom admin forms."""
