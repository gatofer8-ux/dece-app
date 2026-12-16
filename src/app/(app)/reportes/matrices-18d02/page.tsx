import Link from "next/link";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import GuiaArchivoFisico from "@/components/GuiaArchivoFisico";
import { usaFormatos18d02 } from "@/lib/formatos18d02";
import type { DocumentoGuia } from "@/lib/guiaArchivoFisico";

function rangoMes(offset = 0) {
  const now = new Date();
  const ini = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1));
  const fin = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset + 1, 0));
  return { desde: ini.toISOString().slice(0, 10), hasta: fin.toISOString().slice(0, 10) };
}

const MATRICES: { clave: string; titulo: string; detalle: string; guia: DocumentoGuia; mensual?: boolean }[] = [
  {
    clave: "casos",
    titulo: "Matriz de casos de riesgo psicosocial (RPS)",
    detalle: "Casos abiertos o vigentes en el período, excepto violencia sexual (va en tipologías y en VS). Toma la ficha del estudiante, el hecho de violencia, los planes y la matriz de riesgos del caso.",
    guia: "registro_casos",
  },
  {
    clave: "socializaciones",
    titulo: "Matriz de socializaciones",
    detalle: "Actividades del período con temática de prevención de drogas, acoso escolar, suicidio, violencia o embarazo.",
    guia: "matriz_socializaciones",
  },
  {
    clave: "tipologias",
    titulo: "Matriz de tipologías (connotación sexual)",
    detalle: "Casos de violencia sexual vigentes en el período, con los datos del hecho de violencia y de la Fiscalía registrados.",
    guia: "matriz_tipologias",
  },
  {
    clave: "vs",
    titulo: "Matriz de violencia sexual y embarazos (menores de 14 años)",
    detalle: "Estudiantes mujeres menores de 14 años con caso de violencia sexual o embarazo vigente en el mes de «Hasta». La hoja lleva el nombre del mes.",
    guia: "matriz_vs_embarazos",
    mensual: true,
  },
];

export default async function Matrices18d02Page({ searchParams }: { searchParams: { desde?: string; hasta?: string } }) {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  if (!usaFormatos18d02(institutionId)) {
    return (
      <div className="max-w-3xl">
        <PageHeader title="Matrices del distrito (E.D1.C1.DE2.)" />
        <div className="card p-4 text-sm text-slate-600">Estas matrices son las del Distrito 18D02.</div>
      </div>
    );
  }
  const def = rangoMes();
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const desde = iso.test(searchParams.desde || "") ? (searchParams.desde as string) : def.desde;
  const hasta = iso.test(searchParams.hasta || "") ? (searchParams.hasta as string) : def.hasta;
  const q = `desde=${desde}&hasta=${hasta}`;

  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title="Matrices del distrito (E.D1.C1.DE2.)"
        description="Excel del Distrito 18D02 llenados con los datos registrados en SADEX."
        action={<Link href="/reportes" className="btn-secondary">← Reportes</Link>}
      />
      <form className="card p-4 flex flex-wrap items-end gap-3" method="get">
        <div>
          <label className="label" htmlFor="m-desde">Desde</label>
          <input id="m-desde" type="date" name="desde" defaultValue={desde} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="m-hasta">Hasta</label>
          <input id="m-hasta" type="date" name="hasta" defaultValue={hasta} className="input" />
        </div>
        <button className="btn-secondary" type="submit">Aplicar período</button>
      </form>
      <div className="card p-4 text-sm text-amber-900 bg-amber-50 border-amber-200">
        Antes de enviar cada matriz, revísela: SADEX solo escribe los datos que tiene registrados y, en las columnas con lista desplegable,
        únicamente un valor idéntico al del catálogo del distrito. Las celdas en blanco se eligen o completan en el Excel. No cambie las
        columnas de la institución: se llenan solas con el código AMIE.
      </div>
      <div className="space-y-4">
        {MATRICES.map((m) => (
          <div key={m.clave} className="card p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-900">{m.titulo}</div>
                <div className="text-sm text-slate-600">{m.detalle}</div>
                {m.mensual && <div className="text-xs text-slate-500 mt-1">Mes: {hasta.slice(0, 7)}</div>}
              </div>
              <a href={`/api/reportes/matrices-18d02?matriz=${m.clave}&${q}`} className="btn-primary text-sm whitespace-nowrap">
                ⬇ Excel
              </a>
            </div>
            <GuiaArchivoFisico documento={m.guia} />
          </div>
        ))}
      </div>
    </div>
  );
}
