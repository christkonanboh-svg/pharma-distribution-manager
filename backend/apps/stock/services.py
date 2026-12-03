from django.db.models import Sum, Q
from django.utils import timezone
from .models import Lot, MouvementStock

def effet(m):
    if m.type in ("ENTREE","RETOUR"): return abs(m.quantite)
    if m.type in ("SORTIE","RETRAIT"): return -abs(m.quantite)
    return m.quantite

def quantite_physique(lot):
    return sum(effet(m) for m in lot.mouvements.all())

def reservations_actives(lot):
    from apps.commandes.models import ReservationStock
    return ReservationStock.objects.filter(lot=lot,active=True).aggregate(v=Sum("quantite"))["v"] or 0

def quantite_disponible_lot(lot):
    if lot.date_peremption < timezone.localdate() or lot.statut!="DISPONIBLE": return 0
    return max(0,quantite_physique(lot)-reservations_actives(lot))

def stock_produit(produit):
    return sum(quantite_disponible_lot(l) for l in produit.lots.all())

def etat_stock(produit):
    q=stock_produit(produit)
    return "RUPTURE" if q<=0 else ("SOUS_SEUIL" if q<produit.seuil_stock_minimal else "EN_STOCK")

def prelever_fefo(produit, quantite, lock=False):
    qs=Lot.objects.filter(produit=produit,statut="DISPONIBLE",date_peremption__gte=timezone.localdate()).order_by("date_peremption","date_reception")
    if lock: qs=qs.select_for_update()
    rest=quantite; allocations=[]
    for lot in qs:
        dispo=quantite_disponible_lot(lot)
        pris=min(dispo,rest)
        if pris:
            allocations.append((lot,pris)); rest-=pris
        if rest<=0: break
    return allocations,rest


def liberer_reservations_lot(lot):
    from apps.commandes.models import ReservationStock
    reservations=list(ReservationStock.objects.select_for_update().filter(lot=lot,active=True).select_related("ligne"))
    for reservation in reservations:
        line=reservation.ligne
        line.quantite_reservee=max(0,line.quantite_reservee-reservation.quantite)
        line.save(update_fields=["quantite_reservee"])
        reservation.active=False
        reservation.save(update_fields=["active"])
