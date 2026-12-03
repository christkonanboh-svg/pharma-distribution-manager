from django.http import JsonResponse

def accueil(request):
    """Réponse minimale à la racine : l'API vit sous /api/."""
    return JsonResponse({
        "service": "dpci-api",
        "api": "/api/",
        "sante": "/api/health/",
        "administration": "/admin/",
    })

def health(request):
    return JsonResponse({"status": "ok", "service": "dpci-api"})
