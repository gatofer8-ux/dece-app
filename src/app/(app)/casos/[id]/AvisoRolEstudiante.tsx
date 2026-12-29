import { STUDENT_ROLE_LABELS, noEsVictima, parseStudentRole } from "@/lib/studentRole";

const MENSAJES = {
  "hecho-violencia":
    "Este reporte identifica al estudiante del expediente en la sección 1. Lo recomendable es registrarlo en el expediente de la presunta víctima.",
  restitucion:
    "Este plan es para la presunta víctima. El estudiante no se ha prellenado como víctima: completa esos datos o elabora el plan en el expediente que corresponda.",
  acompanamiento:
    "Este informe es para la presunta víctima. Para este estudiante corresponde más bien el plan de atención psicosocial.",
} as const;

/** Advierte, sin bloquear, cuando la ficha es de víctima y el estudiante del expediente no lo es. */
export default function AvisoRolEstudiante({ rol, documento }: { rol: string | null | undefined; documento: keyof typeof MENSAJES }) {
  const r = parseStudentRole(rol);
  if (!r || !noEsVictima(r)) return null;
  return (
    <p role="note" className="mb-4 max-w-3xl rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <strong>El estudiante consta como: {STUDENT_ROLE_LABELS[r]}.</strong> {MENSAJES[documento]}
    </p>
  );
}
