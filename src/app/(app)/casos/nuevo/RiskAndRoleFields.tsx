"use client";

import { useEffect, useState } from "react";
import { RISK_TYPE_LABELS } from "@/lib/types";
import {
  STUDENT_ROLE_LABELS,
  STUDENT_ROLES,
  orientacionRol,
  requiereRolEstudiante,
  sugerirRolEstudiante,
  type StudentRole,
} from "@/lib/studentRole";

/** Tipo de riesgo y, solo si es violencia, el rol del estudiante con una sugerencia según el relato. */
export default function RiskAndRoleFields({ descriptionId }: { descriptionId: string }) {
  const [riskType, setRiskType] = useState(Object.keys(RISK_TYPE_LABELS)[0]);
  const [other, setOther] = useState("");
  const [role, setRole] = useState("");
  const [relato, setRelato] = useState("");
  const activo = requiereRolEstudiante(riskType, other);

  // El relato vive en un textarea no controlado (también lo llena el dictado): se lee del DOM.
  useEffect(() => {
    if (!activo) return;
    const leer = () => setRelato((document.getElementById(descriptionId) as HTMLTextAreaElement | null)?.value || "");
    leer();
    const t = setInterval(leer, 1000);
    return () => clearInterval(t);
  }, [activo, descriptionId]);

  const sugerido = activo ? sugerirRolEstudiante(relato) : null;
  const orientacion = role && role !== "POR_DETERMINAR" ? orientacionRol(role as StudentRole, riskType) : null;

  return (
    <>
      <div>
        <label className="label" htmlFor="risk_type">Tipo de riesgo *</label>
        <select id="risk_type" name="risk_type" required className="select" value={riskType} onChange={(e) => setRiskType(e.target.value)}>
          {Object.entries(RISK_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="risk_type_other">Especificar (si es &quot;Otro&quot;)</label>
        <input id="risk_type_other" name="risk_type_other" className="input" value={other} onChange={(e) => setOther(e.target.value)} />
      </div>

      {activo && (
        <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
          <label className="label" htmlFor="student_role">¿Qué rol tendría el estudiante en el hecho? *</label>
          <select id="student_role" name="student_role" required className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Seleccionar...</option>
            {STUDENT_ROLES.map((r) => (
              <option key={r} value={r}>{STUDENT_ROLE_LABELS[r]}</option>
            ))}
            <option value="POR_DETERMINAR">Por determinar</option>
          </select>
          {sugerido && sugerido !== role && (
            <p className="text-xs text-slate-600">
              Según el relato podría ser: <strong>{STUDENT_ROLE_LABELS[sugerido]}</strong>.{" "}
              <button type="button" className="text-brand-700 font-semibold underline" onClick={() => setRole(sugerido)}>
                Usar
              </button>
            </p>
          )}
          <p className="text-xs text-slate-500">
            {orientacion
              ? `${orientacion.resumen} Al guardar verás los pasos sugeridos en el expediente.`
              : "Es una presunción de trabajo y puedes cambiarla después en el expediente."}
          </p>
        </div>
      )}
    </>
  );
}
