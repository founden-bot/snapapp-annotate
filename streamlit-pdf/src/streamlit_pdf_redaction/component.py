from __future__ import annotations

import base64
import hashlib
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Sequence

import streamlit.components.v1 as components

ALL_PII_KINDS: tuple[str, ...] = (
    "email",
    "ssn",
    "card",
    "phone",
    "iban",
)

ALL_TOOLS: tuple[str, ...] = (
    "redact-black",
    "redact-white",
    "mosaic",
    "box",
    "arrow",
    "highlight",
    "text",
    "select",
)

_FRONTEND_DIR = Path(__file__).resolve().parent / "frontend"
_component_func = components.declare_component(
    "streamlit_pdf_redaction",
    path=str(_FRONTEND_DIR),
)


def _bytes_to_pdf_data_url(raw: bytes) -> str:
    encoded = base64.b64encode(raw).decode("ascii")
    return f"data:application/pdf;base64,{encoded}"


def _encode_pdf(pdf: Any) -> tuple[str | None, str, str | None]:
    """Convert any supported Python PDF source to a browser-safe URL or data URL, content key, and filename."""
    if pdf is None:
        return None, "none", None

    if isinstance(pdf, str):
        stripped = pdf.strip()
        if stripped.startswith(("data:", "http://", "https://")):
            return stripped, hashlib.sha256(stripped.encode("utf-8")).hexdigest()[:16], None
        p = Path(stripped)
        if p.is_file():
            raw = p.read_bytes()
            return _bytes_to_pdf_data_url(raw), hashlib.sha256(raw).hexdigest()[:16], p.name
        if stripped.startswith("/"):
            return stripped, hashlib.sha256(stripped.encode("utf-8")).hexdigest()[:16], Path(stripped).name
        raise FileNotFoundError(f"PDF path does not exist and is not an HTTP/data URL: {pdf!r}")

    if isinstance(pdf, Path):
        if not pdf.is_file():
            raise FileNotFoundError(f"PDF file not found: {pdf}")
        raw = pdf.read_bytes()
        return _bytes_to_pdf_data_url(raw), hashlib.sha256(raw).hexdigest()[:16], pdf.name

    if isinstance(pdf, (bytes, bytearray, memoryview)):
        raw = bytes(pdf)
        return _bytes_to_pdf_data_url(raw), hashlib.sha256(raw).hexdigest()[:16], None

    # Streamlit UploadedFile, io.BytesIO, or file-like object
    inferred_name = getattr(pdf, "name", None)
    if isinstance(inferred_name, str) and inferred_name.strip():
        inferred_name = Path(inferred_name).name
    else:
        inferred_name = None

    if hasattr(pdf, "getvalue") and callable(pdf.getvalue):
        raw = bytes(pdf.getvalue())
        return _bytes_to_pdf_data_url(raw), hashlib.sha256(raw).hexdigest()[:16], inferred_name

    if hasattr(pdf, "read") and callable(pdf.read):
        pos = pdf.tell() if hasattr(pdf, "tell") and callable(pdf.tell) else None
        raw = pdf.read()
        if pos is not None and hasattr(pdf, "seek") and callable(pdf.seek):
            pdf.seek(pos)
        if not isinstance(raw, (bytes, bytearray)):
            raise TypeError("File-like PDF object must return bytes when read().")
        raw_bytes = bytes(raw)
        return _bytes_to_pdf_data_url(raw_bytes), hashlib.sha256(raw_bytes).hexdigest()[:16], inferred_name

    raise TypeError(
        f"Unsupported pdf type {type(pdf).__name__!r}. "
        "Pass bytes, Path, str (file path or URL), Streamlit UploadedFile, or None."
    )


@dataclass(frozen=True)
class PdfRedactionResult:
    """Permanently flattened, leak-verified PDF returned when the user exports from the editor."""

    data_url: str
    file_name: str
    page_count: int
    redaction_count: int
    annotation_count: int
    dpi: int
    verification: dict[str, Any]
    save_id: str = ""

    @property
    def pdf_bytes(self) -> bytes:
        """Raw exported clean PDF bytes."""
        if "," not in self.data_url:
            return b""
        _, b64 = self.data_url.split(",", 1)
        return base64.b64decode(b64)

    @property
    def bytes(self) -> bytes:
        """Alias for `.pdf_bytes`."""
        return self.pdf_bytes

    @property
    def clean(self) -> bool:
        """True when post-export verification confirmed 0 text streams, 0 fonts, 0 metadata, and 0 leaks."""
        return bool(self.verification.get("clean", False))

    @property
    def text_streams_found(self) -> int:
        """Number of surviving text streams detected in the exported PDF (0 for clean flattened exports)."""
        return int(self.verification.get("textStreamsFound", 0))

    @property
    def metadata_fields_found(self) -> list[str]:
        """Any surviving /Info metadata keys detected in the exported PDF (empty list when clean)."""
        fields = self.verification.get("metadataFieldsFound")
        return list(fields) if isinstance(fields, list) else []


def pdf_redaction_editor(
    pdf: Any = None,
    *,
    auto_detect_pii: bool = True,
    pii_kinds: Sequence[str] | None = None,
    dpi: int = 150,
    quality: float = 0.9,
    initial_tool: str = "redact-black",
    file_name: str | None = None,
    forbidden_strings: Sequence[str] | None = None,
    save_label: str | None = None,
    cancel_label: str | None = None,
    pdfjs_src: str | None = None,
    worker_src: str | None = None,
    license_key: str | None = None,
    theme: str = "auto",
    height: int = 680,
    key: str | None = None,
) -> PdfRedactionResult | None:
    """Render the interactive SnapApp permanent PDF redaction editor inside Streamlit.

    The PDF is rendered, scanned for PII, flattened into clean image-only pages, stripped of metadata,
    and verified for zero surviving text streams entirely in the user's browser before the clean PDF
    bytes are returned to Python.

    Returns a `PdfRedactionResult` once the user exports the redacted PDF, or `None` before export.
    """
    if pii_kinds is not None:
        invalid_pii = [k for k in pii_kinds if k not in ALL_PII_KINDS]
        if invalid_pii:
            raise ValueError(f"Unknown pii_kinds: {invalid_pii}. Valid values: {list(ALL_PII_KINDS)}")
    if initial_tool not in ALL_TOOLS:
        raise ValueError(f"Unknown initial_tool {initial_tool!r}. Valid tools: {list(ALL_TOOLS)}")
    if int(dpi) not in (72, 100, 120, 150, 200, 300):
        raise ValueError(f"dpi must be one of (72, 100, 120, 150, 200, 300), got {dpi!r}")
    if theme not in ("auto", "light", "dark"):
        raise ValueError(f"theme must be 'auto', 'light', or 'dark', got {theme!r}")

    pdf_src, pdf_key, inferred_name = _encode_pdf(pdf)
    resolved_license = (
        license_key
        if license_key is not None
        else (os.environ.get("SNAPAPP_ANNOTATE_KEY") or os.environ.get("SNAPAPP_ANNOTATE_LICENSE_KEY"))
    )

    options: dict[str, Any] = {
        "autoDetectPii": bool(auto_detect_pii),
        "dpi": int(dpi),
        "quality": max(0.5, min(1.0, float(quality))),
        "initialTool": initial_tool,
    }
    if pii_kinds is not None:
        options["piiKinds"] = list(pii_kinds)
    resolved_file_name = file_name or inferred_name
    if resolved_file_name:
        options["fileName"] = str(resolved_file_name)
    if forbidden_strings is not None:
        options["forbiddenStrings"] = [str(s) for s in forbidden_strings if str(s)]
    if save_label is not None:
        options["saveLabel"] = str(save_label)
    if cancel_label is not None:
        options["cancelLabel"] = str(cancel_label)
    if worker_src is not None:
        options["workerSrc"] = str(worker_src)
    if resolved_license:
        options["licenseKey"] = str(resolved_license)

    raw = _component_func(
        pdf=pdf_src,
        pdfKey=pdf_key,
        pdfjsSrc=str(pdfjs_src) if pdfjs_src else None,
        options=options,
        theme=theme,
        height=max(420, int(height)),
        key=key,
        default=None,
    )

    if not isinstance(raw, dict) or raw.get("action") != "save" or not raw.get("dataUrl"):
        return None

    return PdfRedactionResult(
        data_url=str(raw["dataUrl"]),
        file_name=str(raw.get("fileName") or "redacted.pdf"),
        page_count=int(raw.get("pageCount") or 0),
        redaction_count=int(raw.get("redactionCount") or 0),
        annotation_count=int(raw.get("annotationCount") or 0),
        dpi=int(raw.get("dpi") or dpi),
        verification=dict(raw.get("verification") or {}),
        save_id=str(raw.get("saveId") or ""),
    )
