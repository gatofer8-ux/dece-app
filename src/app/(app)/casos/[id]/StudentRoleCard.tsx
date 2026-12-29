import Link from "next/link";
import type { CaseFileRow } from "@/lib/types";
import { STUDENT_ROLE_LABELS, STUDENT_ROLES, orientacionRol, parseStudentRole, sugerirRolEstudiante } from "@/lib/studentRole";
import { updateStudentRole } from "../actions";

/** Rol presunto del estudiante en un caso de violencia y pasos sugeridos según ese rol. */
export default function StudentRoleCard({ caseFile }: { caseFile: CaseFileRow }) {
  const rol = parseStudentRole(caseFile.student_role);
  const sugerido = rol ? null : sugerirRolEstudiante(caseFile.description);
  const o = rol ? orientacionRol(rol, caseFile.risk_type) : null;

  return (
    <section className={`card p-5 ${rol ? "" : "border-amber-300 bg-amber-50/40"}`}>
      <h2 className="text-sm font-semibold text-slate-700 mb-3">Rol del estudiante en el hecho</h2>
      <form key={rol ?? "sin-rol"} action={updateStudentRole.bind(null, caseFile.id)} className="flex flex-wrap items-center gap-2">
        <select name="student_role" aria-label="Rol del estudiante en el hecho" defaultValue={rol ?? ""} className="select flex-1 min-w-[14rem]">
          <option value="">Por determinar</option>
          {STUDENT_ROLES.map((r) => (
            <option key={r} value={r}>{STUDENT_ROLE_LABELS[r]}</option>
          ))}
        </select>
        <button type="submit" className="btn-secondary text-xs">Guardar rol</button>
      </form>

      {!o && (
        <p className="text-xs text-amber-900 mt-2">
          Precisa el rol para ver los pasos sugeridos. Mientras no conste, las fichas y matrices tratan al estudiante como presunta víctima.
          {sugerido && (
            <> Según el relato podría ser: <strong>{STUDENT_ROLE_LABELS[sugerido]}</strong>.</>
          )}
        </p>
      )}

      {o && (
        <div className="mt-3 text-sm space-y-3">
          <p className="text-slate-600">{o.resumen}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1">Pasos sugeridos</h3>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                {o.pasos.map((p) => (
                  <li key={p.texto}>
                    {p.ruta ? (
                      <Link href={`/casos/${caseFile.id}/${p.ruta}`} className="text-brand-700 hover:underline">{p.texto}</Link>
                    ) : (
                      p.texto
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1">Evitar</h3>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                {o.evitar.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>
          </div>
          <p className="text-xs text-slate-400">Orientación técnica. No reemplaza las rutas y protocolos vigentes.</p>
        </div>
      )}
    </section>
  );
}
