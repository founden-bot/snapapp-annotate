"""Uploaded images that people can mark up in your Django forms and in the admin: arrows, boxes, text, numbered steps, crop and redaction."""

__version__ = "1.0.0"
__all__ = ["AdminImageAnnotation", "ImageAnnotation", "delete_replaced_files"]


def __getattr__(name):
    # Django may only be imported here once its settings are there.
    if name in ("AdminImageAnnotation", "ImageAnnotation"):
        from . import widgets

        return getattr(widgets, name)
    if name == "delete_replaced_files":
        from .files import delete_replaced_files

        return delete_replaced_files
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
