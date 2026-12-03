from django.contrib.auth import authenticate
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.authentication import TokenAuthentication
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from .models import Utilisateur
from .serializers import UtilisateurSerializer, ConnexionSerializer, CreationUtilisateurSerializer, ModificationUtilisateurSerializer
from .permissions import EstAdministrateur

@api_view(["POST"])
@permission_classes([AllowAny])
def connexion(request):
    serializer = ConnexionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = authenticate(request, identifiant=serializer.validated_data["identifiant"], password=serializer.validated_data["mot_de_passe"])
    if user is None:
        return Response({"detail": "Identifiant ou mot de passe incorrect."}, status=status.HTTP_400_BAD_REQUEST)
    if not user.is_active:
        return Response({"detail": "Ce compte est désactivé."}, status=status.HTTP_403_FORBIDDEN)
    token, _ = Token.objects.get_or_create(user=user)
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    from apps.audit.models import JournalAction
    JournalAction.objects.create(utilisateur=user,action="CONNEXION",entite="auth",details={"identifiant":user.identifiant})
    return Response({"token": token.key, "utilisateur": UtilisateurSerializer(user).data})

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def moi(request):
    return Response(UtilisateurSerializer(request.user).data)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def deconnexion(request):
    from apps.audit.models import JournalAction
    JournalAction.objects.create(utilisateur=request.user,action="DECONNEXION",entite="auth",details={"identifiant":request.user.identifiant})
    request.auth.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)

class UtilisateurViewSet(viewsets.ModelViewSet):
    authentication_classes = [TokenAuthentication]
    permission_classes = [EstAdministrateur]
    http_method_names = ["get", "post", "patch", "head", "options"]
    queryset = Utilisateur.objects.all()
    search_fields = ["identifiant", "nom", "email"]
    filterset_fields = ["role", "statut"]
    ordering_fields = ["nom", "identifiant", "date_creation"]

    def get_serializer_class(self):
        if self.action == "create":
            return CreationUtilisateurSerializer
        if self.action in ("update", "partial_update"):
            return ModificationUtilisateurSerializer
        return UtilisateurSerializer

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(UtilisateurSerializer(instance).data)

    def partial_update(self, request, *args, **kwargs):
        kwargs["partial"] = True
        return self.update(request, *args, **kwargs)
