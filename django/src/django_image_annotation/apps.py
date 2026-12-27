from django.apps import AppConfig


class ImageAnnotationConfig(AppConfig):
    """In INSTALLED_APPS so that Django finds the two scripts in `static/`. There are no models and no migrations."""

    name = "django_image_annotation"
    verbose_name = "Image annotation"
