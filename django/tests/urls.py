from django import forms
from django.conf import settings
from django.contrib import admin
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from django.template import Context, Template
from django.urls import path, re_path
from django.views.static import serve

from django_image_annotation import ImageAnnotation

from .shop.models import Ticket

PAGE = Template("<!doctype html><html lang=en><title>Ticket</title>{{ form.media }}<form method=post enctype=multipart/form-data>{{ csrf }}{{ form.as_p }}<button>Save</button></form>")


def page(request, pk=None, first=False):
    widget = ImageAnnotation(screen_capture=True, open_on_add=first, tools=["arrow", "text", "step", "redact"] if first else None)
    form_class = forms.modelform_factory(Ticket, fields=["title", "screenshot"], widgets={"screenshot": widget})
    form = form_class(request.POST or None, request.FILES or None, instance=pk and get_object_or_404(Ticket, pk=pk))
    if request.method == "POST" and form.is_valid():
        return redirect(f"/{form.save().pk}/")
    from django.middleware.csrf import get_token

    from django.utils.html import format_html

    return HttpResponse(PAGE.render(Context({"form": form, "csrf": format_html('<input type="hidden" name="csrfmiddlewaretoken" value="{}">', get_token(request))})))


def stored(request, pk):
    ticket = get_object_or_404(Ticket, pk=pk)
    folder = settings.MEDIA_ROOT / "screenshots"
    return JsonResponse({"picture": ticket.screenshot.url if ticket.screenshot else None, "files": len(list(folder.glob("*"))) if folder.exists() else 0})


urlpatterns = [
    path("", page), path("first/", page, {"first": True}), path("<int:pk>/", page), path("<int:pk>.json", stored), path("admin/", admin.site.urls),
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]
