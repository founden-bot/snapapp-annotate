from django.db import models

from django_image_annotation import delete_replaced_files


class Ticket(models.Model):
    title = models.CharField(max_length=80, blank=True)
    screenshot = models.ImageField(upload_to="screenshots", blank=True)


class Photo(models.Model):
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE)
    image = models.ImageField(upload_to="photos", blank=True)


delete_replaced_files(Ticket, "screenshot")
