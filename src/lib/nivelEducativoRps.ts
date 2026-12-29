/** «NIVEL EDUCATIVO» es fórmula en el formato RPS-EIS: mismo resultado, para mostrarlo sin recalcular. */
export function nivelEducativo(grado: string): string {
  if (/^Inicial/.test(grado)) return "Inicial";
  const m = /^(\d+)\S* año (Básica|Bachillerato)$/i.exec(grado);
  if (!m) return "";
  const n = Number(m[1]);
  if (/bach/i.test(m[2])) return "Bachillerato";
  return n === 1 ? "Preparatoria" : n <= 4 ? "Básica elemental" : n <= 7 ? "Básica media" : "Básica Superior";
}
