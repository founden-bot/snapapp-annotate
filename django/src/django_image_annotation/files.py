from django.db import transaction
from django.db.models.signals import post_save, pre_save


def delete_replaced_files(model, *fields):
    """
    Django keeps the old file when a FileField gets a new one, so after somebody covers a name in a picture, the picture
    from before is still in your storage. Call this once per model, for example at the end of models.py:

        delete_replaced_files(Ticket, "screenshot")

    The old file goes once the save is committed, unless another row of the model uses it too. `update()` and
    `bulk_update()` send no signals, so they are not seen.
    """

    def remember(sender, instance, raw=False, using=None, **kwargs):
        rows = None if raw or not instance.pk else sender._base_manager.using(using).filter(pk=instance.pk)
        instance._files_before = (rows.values(*fields).first() if rows is not None else None) or {}

    def delete(sender, instance, using=None, **kwargs):
        before = instance.__dict__.pop("_files_before", {})
        for field in fields:
            old, now = before.get(field), getattr(instance, field)
            if old and old != now.name:
                def gone(old=old, storage=now.storage, field=field):
                    if not sender._base_manager.using(using).filter(**{field: old}).exists():
                        storage.delete(old)

                transaction.on_commit(gone, using=using)

    for signal, receiver in ((pre_save, remember), (post_save, delete)):
        signal.connect(receiver, sender=model, weak=False, dispatch_uid=f"image-annotation-{receiver.__name__}-{model._meta.label}")
