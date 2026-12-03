import { describe, expect, it } from "vitest";
import { codePeremption, etatStock, lotVendable, quantiteRestante, statutEffectif } from "@/domain/stock";
import { validerReception, type SaisieReception } from "@/domain/validationReferentiels";

const JOUR = new Date("2026-11-25T10:00:00");

describe("règles de stock", () => {
  it("RG-04 : rupture à zéro, sous seuil en dessous du seuil", () => {
    expect(etatStock(0, 50)).toBe("RUPTURE");
    expect(etatStock(49, 50)).toBe("SOUS_SEUIL");
    expect(etatStock(50, 50)).toBe("EN_STOCK");
  });

  it("RG-02 : un lot disponible dont la date est passée devient périmé", () => {
    expect(statutEffectif("DISPONIBLE", "2026-11-24", JOUR)).toBe("PERIME");
    expect(statutEffectif("DISPONIBLE", "2026-11-25", JOUR)).toBe("DISPONIBLE");
    expect(statutEffectif("RETIRE", "2026-01-01", JOUR)).toBe("RETIRE");
  });

  it("RG-03 : à surveiller sous le seuil de jours", () => {
    expect(codePeremption("2026-12-07", 90, JOUR)).toBe("A_SURVEILLER");
    expect(codePeremption("2027-09-30", 90, JOUR)).toBe("CONFORME");
    expect(codePeremption("2026-11-20", 90, JOUR)).toBe("PERIME");
  });

  it("RG-05 : seuls les lots disponibles et non périmés sont vendables", () => {
    expect(lotVendable("DISPONIBLE", "2027-01-01", JOUR)).toBe(true);
    expect(lotVendable("QUARANTAINE", "2027-01-01", JOUR)).toBe(false);
    expect(lotVendable("DISPONIBLE", "2026-11-01", JOUR)).toBe(false);
  });

  it("RG-06 : la quantité restante se déduit des mouvements", () => {
    const mouvements = [
      { type: "ENTREE", quantite: 100 },
      { type: "SORTIE", quantite: 21 },
      { type: "AJUSTEMENT", quantite: -4 },
      { type: "RETOUR", quantite: 2 },
    ] as const;
    expect(quantiteRestante(mouvements)).toBe(77);
    expect(
      quantiteRestante([
        { type: "ENTREE", quantite: 5 },
        { type: "RETRAIT", quantite: 9 },
      ]),
    ).toBe(0);
  });
});

describe("validerReception (RG-09)", () => {
  const ok: SaisieReception = {
    produit: "p",
    fournisseur: "f",
    numero_lot: "LOT-1",
    date_fabrication: "2026-01-10",
    date_peremption: "2028-01-10",
    quantite_recue: "100",
    emplacement: "A-1",
  };

  it("accepte une réception complète", () => {
    expect(validerReception(ok, JOUR)).toEqual({});
  });

  it("exige le numéro de lot et la date de péremption", () => {
    const e = validerReception({ ...ok, numero_lot: " ", date_peremption: "" }, JOUR);
    expect(e.numero_lot).toBeDefined();
    expect(e.date_peremption).toBeDefined();
  });

  it("refuse un lot déjà périmé, une fabrication future ou une quantité nulle", () => {
    expect(validerReception({ ...ok, date_peremption: "2026-11-24" }, JOUR).date_peremption).toMatch(/périmé/);
    expect(validerReception({ ...ok, date_fabrication: "2026-12-01" }, JOUR).date_fabrication).toBeDefined();
    expect(validerReception({ ...ok, quantite_recue: "0" }, JOUR).quantite_recue).toBeDefined();
  });
});
