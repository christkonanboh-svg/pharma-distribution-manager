import uuid
from django.conf import settings
from django.db import models
class JournalAction(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    utilisateur=models.ForeignKey(settings.AUTH_USER_MODEL,on_delete=models.PROTECT,null=True,blank=True)
    action=models.CharField(max_length=80,db_index=True)
    entite=models.CharField(max_length=80,blank=True)
    entite_id=models.CharField(max_length=80,blank=True)
    details=models.JSONField(default=dict,blank=True)
    adresse_ip=models.GenericIPAddressField(null=True,blank=True)
    date_action=models.DateTimeField(auto_now_add=True,db_index=True)
    class Meta: db_table="journal_actions"; ordering=["-date_action"]
    def delete(self,*a,**kw): raise ValueError("Le journal d'audit est inaltérable.")
