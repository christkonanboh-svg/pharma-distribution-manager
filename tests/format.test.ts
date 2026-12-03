import { describe, expect, it } from "vitest";
import { formatFcfa, initiales, joursRestants } from "@/lib/format";

describe("formatFcfa", () => {
  it("sépare les milliers et ajoute la devise", () => {
    expect(formatFcfa(12500).replace(/\s/g, " ")).toBe("12 500 FCFA");
  });
});

describe("initiales", () => {
  it("prend la première lettre des deux premiers mots", () => {
    expect(initiales("Awa Konan")).toBe("AK");
    expect(initiales("m.diabate")).toBe("MD");
  });
});

describe("joursRestants", () => {
  const ref = new Date(2026, 10, 25, 15, 30);
  it("compte en jours entiers, sans tenir compte de l'heure", () => {
    expect(joursRestants("2026-11-25", ref)).toBe(0);
    expect(joursRestants("2026-12-25", ref)).toBe(30);
  });
  it("est négatif pour une date dépassée", () => {
    expect(joursRestants("2026-11-20", ref)).toBe(-5);
  });
});
