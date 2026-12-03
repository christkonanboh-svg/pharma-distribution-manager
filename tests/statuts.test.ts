import { describe, expect, it } from "vitest";
import { etatPeremption } from "@/domain/statuts";

const ref = new Date(2026, 10, 25);

describe("etatPeremption (RG-02, RG-03)", () => {
  it("marque périmé un lot dont la date est dépassée", () => {
    expect(etatPeremption("2026-11-24", 90, ref).label).toBe("Périmé");
  });
  it("reste valide le jour même de la péremption", () => {
    expect(etatPeremption("2026-11-25", 90, ref).label).toBe("À surveiller");
  });
  it("passe « à surveiller » sous le seuil, « conforme » au-delà", () => {
    expect(etatPeremption("2027-02-22", 90, ref).label).toBe("À surveiller");
    expect(etatPeremption("2027-02-23", 90, ref).label).toBe("Conforme");
  });
});
