import {
  Bell,
  Boxes,
  Building2,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  Factory,
  LayoutDashboard,
  PackageCheck,
  PackagePlus,
  Pill,
  Route,
  ScrollText,
  Settings,
  ShieldAlert,
  Truck,
  Undo2,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavEntry {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Phase de la feuille de route où l'écran est construit. */
  phase: number;
  /** Besoins du cahier des charges couverts par l'écran. */
  besoins: string;
}

export interface NavSection {
  label: string;
  entries: readonly NavEntry[];
}

export const navigation = [
  {
    label: "Pilotage",
    entries: [
      { path: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard, phase: 4, besoins: "F-34, F-35" },
      { path: "/alertes", label: "Alertes", icon: Bell, phase: 4, besoins: "F-20, RG-03, RG-04" },
      { path: "/rapports", label: "Rapports", icon: ChartColumn, phase: 5, besoins: "F-36, F-37" },
    ],
  },
  {
    label: "Ventes",
    entries: [
      { path: "/commandes", label: "Commandes", icon: ClipboardList, phase: 3, besoins: "F-09 à F-14, RG-07" },
      { path: "/clients", label: "Clients", icon: Building2, phase: 2, besoins: "F-06, F-14, F-25" },
    ],
  },
  {
    label: "Logistique",
    entries: [
      { path: "/preparation", label: "Préparation", icon: PackageCheck, phase: 3, besoins: "F-28, RG-01, RG-02" },
      { path: "/livraisons", label: "Livraisons", icon: Truck, phase: 3, besoins: "F-29 à F-31, F-33" },
      { path: "/retours", label: "Retours", icon: Undo2, phase: 5, besoins: "F-32" },
    ],
  },
  {
    label: "Stock",
    entries: [
      { path: "/stock", label: "Stock et lots", icon: Boxes, phase: 2, besoins: "F-16, F-18, RG-05" },
      { path: "/reception", label: "Réception", icon: PackagePlus, phase: 2, besoins: "F-15, RG-09" },
      { path: "/inventaires", label: "Inventaires", icon: ClipboardCheck, phase: 5, besoins: "F-21, F-22, RG-06" },
    ],
  },
  {
    label: "Qualité",
    entries: [
      { path: "/tracabilite", label: "Traçabilité", icon: Route, phase: 4, besoins: "F-23 à F-25, F-27" },
      { path: "/rappels", label: "Rappels de lots", icon: ShieldAlert, phase: 4, besoins: "F-26, RG-08" },
    ],
  },
  {
    label: "Référentiels",
    entries: [
      { path: "/produits", label: "Produits", icon: Pill, phase: 2, besoins: "F-05, F-08" },
      { path: "/fournisseurs", label: "Fournisseurs", icon: Factory, phase: 2, besoins: "F-07" },
    ],
  },
  {
    label: "Administration",
    entries: [
      { path: "/utilisateurs", label: "Utilisateurs", icon: Users, phase: 1, besoins: "F-01 à F-03, RG-10" },
      { path: "/parametres", label: "Paramètres", icon: Settings, phase: 5, besoins: "F-02, RG-03" },
      { path: "/journal", label: "Journal", icon: ScrollText, phase: 5, besoins: "F-04, RG-06" },
    ],
  },
] as const satisfies readonly NavSection[];

export const allEntries = navigation.flatMap((s) => s.entries.map((e) => ({ ...e, section: s.label })));
