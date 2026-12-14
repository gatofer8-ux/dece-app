// Encabezado oficial estándar para los documentos impresos y PDF del DECE Ecuador
// Basado en la imagen corporativa oficial del Ministerio de Educación, Deporte y Cultura ("El Nuevo Ecuador")

import { currentSchoolYearSpaced } from "@/lib/schoolYearText";
import type { DocumentKind, DocumentStandardLine } from "@/lib/documentStandards";
import StandardsBlock from "./StandardsBlock";
import { institutionHeaderName } from "@/lib/institutionHeader";

export default function DocumentHeader({
  title,
  subtitle,
  docKind,
  standards,
  institutionName,
  amieCode,
  sealImage,
  schoolYear,
  compact = false,
  headerMode = "DUAL",
}: {
  title: string;
  subtitle?: string;
  /** Tipo de documento: imprime bajo el título los Estándares de Calidad DECE que evidencia. */
  docKind?: DocumentKind;
  /** Códigos explícitos (p. ej. según el eje de una actividad); tienen prioridad sobre `docKind`. */
  standards?: DocumentStandardLine[];
  institutionName?: string;
  /** Código AMIE de la institución (va junto al nombre en el membrete). */
  amieCode?: string | null;
  sealImage?: string | null;
  schoolYear?: string;
  /** Encabezado más angosto para documentos que deben caber en una sola hoja. */
  compact?: boolean;
  /** DUAL: MinEduc + Colegio | MINEDUC: Solo Planta Central | INSTITUCIONAL: Solo Colegio */
  headerMode?: "DUAL" | "MINEDUC" | "INSTITUTIONAL" | "GOBIERNO";
}) {
  const showMineduc = headerMode === "DUAL" || headerMode === "MINEDUC";
  const showInstitutionSeal = headerMode === "DUAL" || headerMode === "INSTITUTIONAL";
  const displaySchoolYear = schoolYear && schoolYear.trim() ? schoolYear : currentSchoolYearSpaced();

  const displayName = institutionHeaderName(institutionName, amieCode);

  // Membrete oficial del Ministerio (franja "Gobierno del Ecuador" a todo el ancho)
  // con el sello y el nombre de la institución entre sus logos. Su pie va en
  // <GovernmentFooterBand />. Es el mismo diseño del Word (studentFichaDocx.ts).
  if (headerMode === "GOBIERNO") {
    return (
      <header className="mb-4" data-doc-kind={docKind}>
        <div className="border-b-2 border-[#2F5496] pb-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/membrete_gobierno_header.png" alt="Gobierno del Ecuador — Ministerio de Educación, Deporte y Cultura" className="block w-full h-auto select-none" />
          {/* La fila sube hasta la altura de los logos de la franja (el margen en % es relativo al ancho). */}
          <div className="relative flex items-center gap-2" style={{ marginTop: "-6%", marginLeft: "17%", marginRight: "29%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sealImage || "/institution-logo-default.png"} alt="Sello institucional" className="h-10 sm:h-12 w-auto object-contain shrink-0" />
            <div className="flex-1 text-center leading-tight">
              <p className="font-black uppercase text-[#475569] text-[10px] sm:text-[13px]">{displayName}</p>
              <p className="text-[8px] sm:text-[10px] font-bold text-[#767171] uppercase">DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL</p>
              <p className="text-[8px] sm:text-[9px] font-bold text-[#767171] uppercase">AÑO LECTIVO {displaySchoolYear}</p>
            </div>
          </div>
        </div>
        <div className="text-center mt-2.5 bg-[#2F5496] text-white py-1 px-3 rounded-xs shadow-xs">
          <h2 className="font-bold uppercase tracking-wide text-xs sm:text-sm">{title}</h2>
          {subtitle && <p className="text-[10px] text-blue-100 font-medium tracking-normal mt-0.5 opacity-90">{subtitle}</p>}
        </div>
        <StandardsBlock docKind={docKind} standards={standards} className="mt-1.5" />
      </header>
    );
  }

  return (
    <header className="mb-4" data-doc-kind={docKind}>
      {/* Fila superior: Logo MinEduc ("El Nuevo Ecuador") - Membrete Central - Sello Institucional */}
      <div className="flex items-center justify-between gap-3 pb-2 border-b-2 border-[#2F5496]">
        {/* Logo Ministerio de Educación / Planta Central (Izquierda) */}
        {showMineduc ? (
          <div className="w-48 sm:w-56 flex items-center justify-start shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mineduc-logo.png"
              alt="Ministerio de Educación, Deporte y Cultura — El Nuevo Ecuador"
              className={`object-contain ${compact ? "h-9 max-w-[170px]" : "h-11 sm:h-12 max-w-[210px]"}`}
            />
          </div>
        ) : (
          <div className="w-6 shrink-0" />
        )}

        {/* Membrete Central Oficial - Tipografía y posicionamiento exacto */}
        <div className="flex-1 text-center leading-tight space-y-0.5 px-1">
          <h1 className={`font-black uppercase tracking-tight text-[#475569] ${compact ? "text-xs" : "text-xs sm:text-[14px]"}`} style={{ fontFamily: "Britannic Bold, Arial, sans-serif" }}>
            {displayName}
          </h1>
          <p className="text-[10px] sm:text-[11px] font-bold text-[#767171] uppercase tracking-wider" style={{ fontFamily: "Agency FB, Arial, sans-serif" }}>
            DEPARTAMENTO DE CONSEJERÍA ESTUDIANTIL
          </p>
          <p className="text-[9px] sm:text-[10px] font-bold text-[#767171] uppercase tracking-widest" style={{ fontFamily: "Agency FB, Arial, sans-serif" }}>
            AÑO LECTIVO {displaySchoolYear}
          </p>
        </div>

        {/* Sello / Escudo Institucional (Derecha) */}
        {showInstitutionSeal ? (
          <div className="w-20 sm:w-24 flex items-center justify-end shrink-0">
            {sealImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sealImage}
                alt="Sello institucional"
                className={`object-contain drop-shadow-xs ${compact ? "h-11 max-w-[60px]" : "h-13 sm:h-14 max-w-[70px]"}`}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/institution-logo-default.png"
                alt="Sello institucional"
                className={`object-contain drop-shadow-xs ${compact ? "h-11 max-w-[60px]" : "h-13 sm:h-14 max-w-[70px]"}`}
              />
            )}
          </div>
        ) : (
          <div className="w-6 shrink-0" />
        )}
      </div>

      {/* Barra de Título Oficial con el color azul MinEduc (#2F5496) */}
      <div className="text-center mt-2.5 bg-[#2F5496] text-white py-1 px-3 rounded-xs shadow-xs">
        <h2 className={`font-bold uppercase tracking-wide ${compact ? "text-[11px]" : "text-xs sm:text-sm"}`}>
          {title}
        </h2>
        {subtitle && (
          <p className="text-[10px] text-blue-100 font-medium tracking-normal mt-0.5 opacity-90">
            {subtitle}
          </p>
        )}
      </div>

      {/* Codificación según los Estándares de Calidad DECE (como en el registro físico) */}
      <StandardsBlock docKind={docKind} standards={standards} className="mt-1.5" />
    </header>
  );
}

/** Pie del membrete oficial del Ministerio (franja con la dirección), pareja de headerMode="GOBIERNO". */
export function GovernmentFooterBand() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/membrete_gobierno_footer.png"
      alt="Ministerio de Educación, Deporte y Cultura — Av. Amazonas N34-451 y Av. Atahualpa, Quito"
      className="block w-full h-auto mt-6 select-none"
    />
  );
}
