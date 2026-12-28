import type { Metadata } from "next";
import { db } from "@/lib/db";
import MatrizCasosEditor, { type FilaVista } from "@/components/matriz-casos/MatrizCasosEditor";
import { ESTANDAR_MATRIZ, filasIncompletas, resumen, mesValido } from "@/lib/matrizCasosAtendidos";
import SelectorPeriodo from "@/components/matriz-casos/SelectorPeriodo";
import { accesoPorCodigo, matrizAlDia, filasDelPeriodo, mesesDeMatriz, cursosDeInstitucion, profesionalesDeMatriz } from "@/lib/matrizCasosAtendidosDb";
import { guardarFilaExterna, quitarFilaExterna } from "./actions";

export const metadata: Metadata = { title: "Matriz de casos atendidos DECE", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function MatrizExternaPage({ params, searchParams }: { params: { code: string }; searchParams: { mes?: string } }) {
  const mes = mesValido(searchParams.mes);
  const a = accesoPorCodigo(params.code, true);
  if (!a) {
    return (
      <Marco>
        <p className="text-slate-700">El enlace no es válido, venció o fue desactivado. Consulte con el DECE de su institución.</p>
      </Marco>
    );
  }
  const { acceso } = a;
  const matriz = matrizAlDia(a.matriz);
  const inst = db.prepare("SELECT name FROM institutions WHERE id = ?").get(matriz.institution_id) as { name: string } | undefined;
  const filas = filasDelPeriodo(matriz.id, mes);
  // Al navegador solo van las columnas de la matriz (sin identificadores internos de expedientes ni de otros enlaces).
  const vista: FilaVista[] = filas.map((f) => ({
    id: f.id,
    source: f.source,
    locked: f.locked,
    editable: f.access_id === acceso.id,
    student_name: f.student_name,
    course: f.course,
    parallel: f.parallel,
    jornada: f.jornada,
    caso: f.caso,
    detalle: f.detalle,
    observacion: f.observacion,
    profesional: f.profesional,
  }));
  const r = resumen(filas);
  const mias = filas.filter((f) => f.access_id === acceso.id);
  const incompletasMias = filasIncompletas(mias);
  const base = `/api/mc/${acceso.access_code}`;
  const q = mes ? `mes=${mes}` : "";

  return (
    <Marco institucion={inst?.name} anio={matriz.school_year_name}>
      <div className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm text-slate-700 space-y-1">
        <p>
          <strong>{acceso.professional_name}</strong>: registre aquí los casos que atiende. Solo puede editar los casos que usted registró; los demás profesionales y
          los expedientes de SADEX aparecen en solo lectura.
        </p>
        <p className="text-xs">
          Estándar {ESTANDAR_MATRIZ.codigo} «{ESTANDAR_MATRIZ.nombre}»: {ESTANDAR_MATRIZ.descripcion} La información es confidencial: no comparta este enlace.
        </p>
        {matriz.locked ? <p className="font-semibold text-amber-800">La matriz está bloqueada por el DECE: solo lectura y descarga.</p> : null}
      </div>

      <SelectorPeriodo meses={mesesDeMatriz(matriz)} mes={mes} />

      <div className="flex flex-wrap gap-2">
        <a href={`${base}/export${q ? `?${q}` : ""}`} className="btn-secondary text-sm">
          ⬇ Descargar matriz (Excel)
        </a>
        <a href={`${base}/oficio${q ? `?${q}` : ""}`} className="btn-secondary text-sm">
          📄 Oficio para la autoridad (toda la matriz)
        </a>
        <a href={`${base}/oficio?alcance=propio${q ? `&${q}` : ""}`} className="btn-secondary text-sm">
          📄 Oficio solo con mis casos
        </a>
      </div>

      <p className="text-sm text-slate-600">
        Total {r.total} · Vulnerabilidad {r.porTipo.VULNERABILIDAD} · Psicosocial {r.porTipo.PSICOSOCIAL} · NEE {r.porTipo.NEE} · Mis casos {mias.length}
      </p>
      {incompletasMias.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {incompletasMias.length} de sus casos tienen datos por completar (marcados con «Falta»).
        </p>
      )}

      <MatrizCasosEditor
        filas={vista}
        cursos={cursosDeInstitucion(matriz.institution_id, matriz.id)}
        profesionales={profesionalesDeMatriz(matriz.institution_id, matriz.id)}
        matrizBloqueada={!!matriz.locked}
        puedeAgregar
        profesionalFijo={acceso.professional_name}
        guardar={guardarFilaExterna.bind(null, acceso.access_code)}
        quitar={quitarFilaExterna.bind(null, acceso.access_code)}
      />
    </Marco>
  );
}

function Marco({ children, institucion, anio }: { children: React.ReactNode; institucion?: string; anio?: string }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <header>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Departamento de Consejería Estudiantil</p>
          <h1 className="text-xl font-bold text-slate-900">Matriz de casos atendidos{anio ? ` · ${anio}` : ""}</h1>
          {institucion && <p className="text-sm text-slate-600">{institucion}</p>}
        </header>
        {children}
      </div>
    </main>
  );
}
