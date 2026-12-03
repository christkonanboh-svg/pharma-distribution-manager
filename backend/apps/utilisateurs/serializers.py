from rest_framework import serializers
from .models import Utilisateur

class UtilisateurSerializer(serializers.ModelSerializer):
    derniere_connexion = serializers.DateTimeField(source="last_login", read_only=True, allow_null=True)
    class Meta:
        model = Utilisateur
        fields = ("id", "identifiant", "nom", "email", "role", "fonction", "statut", "date_creation", "derniere_connexion")
        read_only_fields = ("id", "date_creation", "derniere_connexion")

class ConnexionSerializer(serializers.Serializer):
    identifiant = serializers.CharField()
    mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False)

class CreationUtilisateurSerializer(serializers.ModelSerializer):
    mot_de_passe = serializers.CharField(write_only=True, min_length=10)
    class Meta:
        model = Utilisateur
        fields = ("id", "identifiant", "nom", "email", "role", "fonction", "statut", "mot_de_passe", "date_creation", "derniere_connexion")
        read_only_fields = ("id", "date_creation", "derniere_connexion")
    def create(self, validated_data):
        password = validated_data.pop("mot_de_passe")
        return Utilisateur.objects.create_user(password=password, **validated_data)

class ModificationUtilisateurSerializer(serializers.ModelSerializer):
    class Meta:
        model = Utilisateur
        fields = ("nom", "email", "role", "fonction", "statut")
