import Link from "next/link";

/** Elige el formato del informe de taller: el del sistema o "Actividades – Comunidad educativa". */
export default function FormatoInformeSelector({ base, actual }: { base: string; actual: "taller" | "comunidad" }) {
  const opciones = [
    { value: "taller", label: "Informe de talleres", ayuda: "Antecedentes, objetivos, desarrollo, conclusiones y recomendaciones." },
    { value: "comunidad", label: "Actividades – Comunidad educativa", ayuda: "Proyecto, objetivo, ejes, estándar, participantes, desarrollo y acuerdos. Se genera con IA desde el guion o una descripción." },
  ] as const;
  return (
    <div className="mb-5">
      <p className="label text-xs">Formato del informe</p>
      <div className="grid gap-2 sm:grid-cols-2 max-w-4xl">
        {opciones.map((o) => (
          <Link
            key={o.value}
            href={o.value === "taller" ? base : `${base}${base.includes("?") ? "&" : "?"}formato=comunidad`}
            aria-current={actual === o.value ? "page" : undefined}
            className={`rounded-lg border p-3 text-left transition-colors ${
              actual === o.value ? "border-brand-500 bg-brand-50 dark:bg-brand-950/30" : "border-slate-200 dark:border-slate-700 hover:border-brand-300"
            }`}
          >
            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{o.label}</span>
            <span className="block text-[11px] text-slate-500">{o.ayuda}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
