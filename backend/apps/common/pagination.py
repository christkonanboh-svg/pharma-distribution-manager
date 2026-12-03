from rest_framework.pagination import PageNumberPagination


class PaginationStandard(PageNumberPagination):
    """Pagination commune aux listes de l'API.

    Le frontend n'affiche pas encore de commandes de pagination : on renvoie donc
    une page large par défaut, tout en laissant ``page_size`` disponible pour les
    écrans qui veulent volontairement une liste courte (ex. réceptions récentes).
    """

    page_size = 200
    page_size_query_param = "page_size"
    max_page_size = 1000
