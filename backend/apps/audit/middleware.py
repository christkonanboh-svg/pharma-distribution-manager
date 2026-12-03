from .models import JournalAction
class JournalActionsMiddleware:
    """Journalise les mutations API sensibles sans enregistrer les secrets ni corps de requête."""
    SENSITIVE=("/api/",)
    def __init__(self,get_response): self.get_response=get_response
    def __call__(self,request):
        response=self.get_response(request)
        if request.method in ("POST","PATCH","PUT","DELETE") and request.path.startswith(self.SENSITIVE):
            user=request.user if getattr(request,"user",None) and request.user.is_authenticated else None
            if user:
                try:
                    JournalAction.objects.create(utilisateur=user,action=request.method,entite=request.path.split("/")[2] if len(request.path.split("/"))>2 else "api",entite_id="",details={"path":request.path,"status":response.status_code},adresse_ip=(request.META.get("REMOTE_ADDR") or None))
                except Exception: pass
        return response
