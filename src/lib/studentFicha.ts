// Datos de la "FICHA PERSONAL DEL ESTUDIANTE" compartidos por la vista de
// impresión y por el Word (.docx), para que ambos muestren exactamente lo mismo.
import type { StudentRow } from "./types";
import { computeAge } from "./student";

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Nombre de la institución con su código AMIE, como en el membrete de la vista previa. */
export function institutionHeaderName(name?: string | null, amieCode?: string | null): string {
  const n = (name || "").trim();
  const amie = (amieCode || "").trim();
  if (!n) return amie ? `UNIDAD EDUCATIVA - ${amie}` : "UNIDAD EDUCATIVA";
  if (amie) return n.includes(amie) ? n : `${n} - ${amie}`;
  return /\b\d{2}H\d{5}\b/.test(n) || n.includes("18H") ? n : `${n} - 18H00313`;
}

function capitalizeFirst(s?: string | null): string {
  return s ? s.charAt(0) + s.slice(1).toLowerCase() : "";
}

export function studentFichaData(student: StudentRow) {
  // La fecha se toma tal cual (AAAA-MM-DD) para no correrla un día por la zona horaria.
  let birthDate = "";
  const m = (student.birth_date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) birthDate = `${m[3]}/${m[2]}/${m[1]}`;
  else if (student.birth_date) {
    const d = new Date(student.birth_date);
    if (!Number.isNaN(d.getTime())) {
      birthDate = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    }
  }

  const nat = student.nationality ? normalize(student.nationality) : "";
  const natEcuatoriana = nat !== "" && nat.includes("ecuator");
  const natColombiana = nat.includes("colomb");
  const natVenezolana = nat.includes("venezol");
  const natEstadounidense = nat.includes("estadounidense") || nat.includes("eeuu") || nat.includes("unidos");
  const natOtra = Boolean(student.nationality) && !natEcuatoriana && !natColombiana && !natVenezolana && !natEstadounidense;

  // Quién firma la autorización de salida: el representante legal marcado.
  let authName = student.representative || "";
  let authDoc = student.representative_document_id || "";
  if (student.legal_guardian === "PADRE" && student.father_name) {
    authName = student.father_name;
    authDoc = student.father_document_id || "";
  } else if (student.legal_guardian === "MADRE" && student.mother_name) {
    authName = student.mother_name;
    authDoc = student.mother_document_id || "";
  }

  const familyRows: { label: string; father: string; mother: string; rep: string }[] = [
    { label: "Nombres y apellidos", father: student.father_name || "", mother: student.mother_name || "", rep: student.representative || "" },
    { label: "Cédula de identidad", father: student.father_document_id || "", mother: student.mother_document_id || "", rep: student.representative_document_id || "" },
    { label: "Instrucción", father: student.father_education || "", mother: student.mother_education || "", rep: student.representative_education || "" },
    { label: "Domicilio", father: student.father_address || "", mother: student.mother_address || "", rep: student.representative_address || "" },
    { label: "Teléfono / celular", father: student.father_phone || "", mother: student.mother_phone || "", rep: student.rep_phone || "" },
    { label: "Profesión u ocupación", father: student.father_occupation || "", mother: student.mother_occupation || "", rep: student.representative_occupation || "" },
    { label: "Lugar del trabajo", father: student.father_workplace || "", mother: student.mother_workplace || "", rep: student.representative_workplace || "" },
  ];

  const documentLabel =
    student.document_type === "PASAPORTE" ? "N° de pasaporte" : student.document_type === "OTRO" ? "N° de documento" : "N° de cédula";

  return {
    birthDate,
    age: computeAge(student.birth_date),
    jornada: capitalizeFirst(student.jornada),
    nationality: { natEcuatoriana, natColombiana, natVenezolana, natEstadounidense, natOtra },
    authName,
    authDoc,
    familyRows,
    documentLabel,
  };
}
