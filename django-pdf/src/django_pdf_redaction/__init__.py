"""Permanent client-side PDF redaction and automatic PII detection widgets for Django forms and Django Admin."""

__version__ = "1.0.0"
__all__ = [
    "ALL_PII_KINDS",
    "AdminPdfRedactionWidget",
    "PdfRedactionWidget",
    "__version__",
]

ALL_PII_KINDS = ("email", "ssn", "card", "phone", "iban")


def __getattr__(name: str):
    # Delay Django imports until Django settings are configured.
    if name in ("PdfRedactionWidget", "AdminPdfRedactionWidget"):
        from . import widgets

        return getattr(widgets, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
