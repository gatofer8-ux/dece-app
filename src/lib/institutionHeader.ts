// Nombre de la institución tal como va en el membrete de los documentos:
// "<nombre> - <código AMIE>". Se usa el AMIE registrado de cada institución.
// Antes se agregaba siempre 18H00313 (Santa Rosa) a cualquier nombre sin "18H".
const AMIE_IN_NAME = /\b\d{2}H\d{5}\b/;

export function institutionHeaderName(name?: string | null, amieCode?: string | null): string {
  const n = (name || "").trim();
  const amie = (amieCode || "").trim();
  if (!n) return amie ? `UNIDAD EDUCATIVA - ${amie}` : "UNIDAD EDUCATIVA";
  if (AMIE_IN_NAME.test(n) || (amie && n.includes(amie))) return n;
  return amie ? `${n} - ${amie}` : n;
}
