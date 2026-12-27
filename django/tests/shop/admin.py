from django.contrib import admin
from django.db import models

from django_image_annotation import AdminImageAnnotation

from .models import Photo, Ticket


class PhotoInline(admin.TabularInline):
    model = Photo
    extra = 0
    formfield_overrides = {models.ImageField: {"widget": AdminImageAnnotation}}


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    inlines = [PhotoInline]
    formfield_overrides = {models.ImageField: {"widget": AdminImageAnnotation(screen_capture=True)}}
