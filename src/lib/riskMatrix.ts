// Helpers de fechas de la Matriz de Riesgos Psicosociales (el formato está en matrizRpsEis.ts),
// el reporte mensual oficial que la institución envía a distrito/zona.

export function computeAge(birthDate: string | null): number | null {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

export function currentReportMonth(): string {
  return new Date().toISOString().slice(0, 7); // 'YYYY-MM'
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const names = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ];
  return m >= 1 && m <= 12 ? `${names[m - 1]} ${y}` : ym;
}

export function parseJsonArray<T>(json: string): T[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
