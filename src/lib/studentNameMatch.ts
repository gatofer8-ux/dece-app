// Relaciona un nombre escrito a mano (p. ej. en Atención diaria, donde el
// estudiante se anota como texto) con un estudiante registrado. Coincide si
// todas las palabras del nombre escrito (al menos dos) están en el nombre
// completo del estudiante, sin importar orden, mayúsculas ni tildes. Si hay más
// de un estudiante posible, no se elige ninguno.
const PARTICULAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y", "SAN", "SANTA"]);

export function palabrasNombre(nombre: string | null | undefined): string[] {
  return (nombre || "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-ZÑ\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !PARTICULAS.has(w));
}

export function nombreCoincide(escrito: string | null | undefined, completo: string | null | undefined): boolean {
  const a = palabrasNombre(escrito);
  if (a.length < 2) return false;
  const b = new Set(palabrasNombre(completo));
  return a.every((w) => b.has(w));
}

/** Índice de estudiantes de una institución para buscar por nombre escrito. */
export function indiceNombres(estudiantes: { id: string; full_name: string }[]) {
  const lista = estudiantes.map((e) => ({ id: e.id, palabras: new Set(palabrasNombre(e.full_name)) }));
  return (escrito: string | null | undefined): string | null => {
    const a = palabrasNombre(escrito);
    if (a.length < 2) return null;
    let encontrado: string | null = null;
    for (const e of lista) {
      if (a.every((w) => e.palabras.has(w))) {
        if (encontrado) return null; // ambiguo
        encontrado = e.id;
      }
    }
    return encontrado;
  };
}
