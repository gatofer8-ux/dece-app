import type { ContenidoInformeCaso } from "@/lib/informeCasoTutor";

function Campo({ nombre, etiqueta, valor, ayuda, tipo = "text" }: { nombre: string; etiqueta: string; valor: string; ayuda?: string; tipo?: string }) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700 dark:text-slate-300">{etiqueta}</span>
      <input name={nombre} type={tipo} defaultValue={valor} className="input mt-1 w-full" />
      {ayuda && <span className="block text-xs text-slate-500 mt-0.5">{ayuda}</span>}
    </label>
  );
}

function Texto({ nombre, etiqueta, valor, ayuda, filas = 4 }: { nombre: string; etiqueta: string; valor: string; ayuda?: string; filas?: number }) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700 dark:text-slate-300">{etiqueta}</span>
      {ayuda && <span className="block text-xs text-slate-500">{ayuda}</span>}
      <textarea name={nombre} defaultValue={valor} rows={filas} className="input mt-1 w-full" />
    </label>
  );
}

/** Formulario del informe de caso al docente tutor (crear y editar). */
export default function InformeCasoForm({
  contenido: c,
  action,
  boton,
  numero,
}: {
  contenido: ContenidoInformeCaso;
  action: (fd: FormData) => Promise<void>;
  boton: string;
  numero: string;
}) {
  const e = c.estudiante;
  const f = c.firmas;
  return (
    <form action={action} className="space-y-5">
      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Encabezado</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo nombre="ciudad" etiqueta="Ciudad" valor={c.ciudad} ayuda="Va antes de la fecha: «Ciudad, 20 de diciembre de 2026»." />
          <Campo nombre="fecha" etiqueta="Fecha de elaboración" valor={c.fecha} tipo="date" />
          <Campo nombre="duracion" etiqueta="Duración prevista" valor={c.duracion} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo nombre="docentesDe" etiqueta="Sres/as. Docentes de" valor={c.docentesDe} />
          <Campo nombre="asunto" etiqueta="Asunto" valor={c.asunto} />
        </div>
        <p className="text-xs text-slate-500">
          Número de informe: <span className="font-mono font-semibold">{numero}</span>
        </p>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Datos personales de la estudiante</h2>
        <p className="text-xs text-slate-500">Tomados del registro de la estudiante: revíselos antes de entregar el informe.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo nombre="estudiante.nombre" etiqueta="Apellidos y nombres completos" valor={e.nombre} />
          <Campo nombre="estudiante.fechaNacimiento" etiqueta="Fecha de nacimiento" valor={e.fechaNacimiento} />
          <Campo nombre="estudiante.cedula" etiqueta="N.° documento de identidad" valor={e.cedula} />
          <Campo nombre="estudiante.nacionalidad" etiqueta="Nacionalidad" valor={e.nacionalidad} />
          <Campo nombre="estudiante.direccion" etiqueta="Dirección domiciliaria" valor={e.direccion} />
          <Campo nombre="estudiante.representante" etiqueta="Nombre del representante" valor={e.representante} />
          <Campo nombre="estudiante.telefono" etiqueta="Número telefónico" valor={e.telefono} />
        </div>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Síntesis de la información</h2>
        <p className="text-xs text-amber-700">
          Este informe lo leen los docentes del curso: incluya solo lo necesario para el acompañamiento pedagógico y resguarde los detalles
          sensibles del caso.
        </p>
        <Texto nombre="situacionActual" etiqueta="Situación actual" valor={c.situacionActual} filas={5} />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Antecedentes familiares, sociales y académicos</p>
        <Texto nombre="antecedenteFamiliar" etiqueta="Familiar" valor={c.antecedenteFamiliar} filas={3} />
        <Texto nombre="antecedenteSocial" etiqueta="Social" valor={c.antecedenteSocial} filas={3} />
        <Texto nombre="antecedenteAcademico" etiqueta="Académico" valor={c.antecedenteAcademico} filas={3} />
        <Texto nombre="conclusiones" etiqueta="Conclusiones" valor={c.conclusiones} />
        <Texto nombre="recomendaciones" etiqueta="Recomendaciones" valor={c.recomendaciones} ayuda="Por ejemplo, la solicitud al docente tutor de convocar a junta extraordinaria." />
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Firmas de responsabilidad</h2>
        <p className="text-xs text-slate-500">Solo nombres y cargos: las firmas se ponen a mano en el documento impreso.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo nombre="firmas.analista" etiqueta="Desarrollo del documento — nombre" valor={f.analista} />
          <Campo nombre="firmas.analistaCargo" etiqueta="Cargo" valor={f.analistaCargo} />
          <Campo nombre="firmas.coordinador" etiqueta="Revisión del documento — nombre" valor={f.coordinador} />
          <Campo nombre="firmas.coordinadorCargo" etiqueta="Cargo" valor={f.coordinadorCargo} />
          <Campo nombre="firmas.autoridad" etiqueta="Aprobación del documento — nombre" valor={f.autoridad} />
          <Campo nombre="firmas.autoridadCargo" etiqueta="Cargo" valor={f.autoridadCargo} />
        </div>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Acta de socialización de caso</h2>
        <Campo
          nombre="cursoActa"
          etiqueta="Docentes que firman (curso, paralelo y jornada)"
          valor={c.cursoActa}
          ayuda="Va en el acta: «…firman los docentes de 8vo EGB, paralelo “A”, jornada matutina». La nómina de asistentes, los asuntos tratados y los acuerdos se llenan a mano."
        />
      </section>

      <div className="flex justify-end">
        <button type="submit" className="btn-primary px-6">
          {boton}
        </button>
      </div>
    </form>
  );
}
