import { describe, it, expect } from "vitest";
import { ESTANDARES, GUIA_DOCUMENTOS, checklistAuditor, rutaCarpeta, ubicacionSugerida, type DocumentoGuia } from "./guiaArchivoFisico";

describe("guía de archivo físico", () => {
  it("hay 14 estándares numerados del 1 al 14", () => {
    expect(ESTANDARES.map((e) => e.numero)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
  });

  it("cada documento apunta a estándares que existen", () => {
    const codigos = new Set(ESTANDARES.map((e) => e.codigo));
    for (const d of Object.values(GUIA_DOCUMENTOS)) {
      // Sin estándar solo se admite con carpeta sugerida (p. ej. horas complementarias).
      if (d.estandar) expect(codigos.has(d.estandar)).toBe(true);
      else expect(d.carpeta?.length).toBeGreaterThan(0);
      for (const t of d.tambien || []) expect(codigos.has(t)).toBe(true);
    }
  });

  it("usa la estructura de carpetas del distrito", () => {
    expect(rutaCarpeta("E.D3.C1.DE11.")).toEqual(["3. D3 DIMENSIÓN PROTECCIÓN INTEGRAL", "C1. ATENCIÓN PSICOSOCIAL", "E.D3.C1.DE11"]);
    // D4 no tiene subcarpeta en el distrito
    expect(rutaCarpeta("E.D4.C1.DE14.")).toEqual(["4. D4. DIMENSIÓN DE CONVIVENCIA ARMÓNICA", "E.D4.C1.DE14"]);
  });

  it("los documentos de casos sugieren el expediente confidencial", () => {
    expect(ubicacionSugerida("ficha_observacion")).toContain("Expediente del estudiante");
    expect(ubicacionSugerida("asesoramiento_autoridad" as DocumentoGuia)).toBe("4. D4. DIMENSIÓN DE CONVIVENCIA ARMÓNICA › E.D4.C1.DE14");
  });

  it("la lista del auditor incluye las firmas del documento", () => {
    const c = checklistAuditor(GUIA_DOCUMENTOS.consentimiento_psicosocial).map((x) => x.texto);
    expect(c).toContain("Firma: Padre, madre o representante legal");
  });
});
