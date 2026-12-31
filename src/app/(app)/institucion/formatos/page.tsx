import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { getInterviewFormat } from "@/lib/entrevistaPreguntasFormat";
import FormatoEntrevistaForm from "./FormatoEntrevistaForm";
import FormatoFichaForm from "./FormatoFichaForm";
import FormatoSeguimientoForm from "./FormatoSeguimientoForm";
import FormatoInformeCasoForm from "./FormatoInformeCasoForm";
import FormatoDerivacionForm from "./FormatoDerivacionForm";
import FormatoPlanAtencionForm from "./FormatoPlanAtencionForm";
import FormatoPlanRestitucionForm from "./FormatoPlanRestitucionForm";
import { planRestitucionInstitucionalActivo } from "@/lib/planRestitucionInstitucional";
import { planAtencionInstitucionalActivo } from "@/lib/planAtencionInstitucional";
import { derivacionInstitucionalActiva } from "@/lib/derivacionInstitucional";
import { informeCasoActivo } from "@/lib/informeCasoTutor";
import { getSeguimientoFormat } from "@/lib/seguimientoInstitucional";
import { getFichaModel, getFichaTemplateName } from "@/lib/studentFichaTemplateStore";
import { FICHA_TEMPLATE_MARKERS } from "@/lib/studentFichaTemplate";
import { codigoDistrito, perfilDeDistrito } from "@/lib/formatosDistrito";
import { distritoPorCodigo } from "@/lib/catalogoAmie";

export default async function FormatosDocumentosPage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const format = getInterviewFormat(institutionId);
  const inst = db.prepare("SELECT seal_image, district, district_code FROM institutions WHERE id = ?").get(institutionId) as
    | { seal_image: string | null; district: string | null; district_code: string | null }
    | undefined;
  const cod = codigoDistrito(inst?.district, inst?.district_code);
  const distrito = cod ? distritoPorCodigo(cod) : null;
  const perfil = perfilDeDistrito(cod);
  const seguimiento = getSeguimientoFormat(institutionId);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link href="/institucion" className="text-xs text-brand-700 hover:underline">← Datos y Membrete Institucional</Link>
      </div>
      <PageHeader
        title="Formatos de documentos"
        description="Adapta los documentos al formato de tu institución. Vale para todos los profesionales de tu institución."
      />
      <div className="card p-4 text-sm">
        <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Formatos de tu distrito</p>
        {cod ? (
          <p>
            Distrito <b>{cod}</b>
            {distrito ? ` ${distrito.nombre} (${distrito.provincia})` : ""}:{" "}
            {perfil ? <b>{perfil.nombre}</b> : "formatos generales de SADEX"}.
          </p>
        ) : (
          <p>Tu institución no tiene distrito registrado: se usan los formatos generales de SADEX.</p>
        )}
        {perfil && <p className="text-xs text-slate-500 mt-1">{perfil.descripcion}</p>}
      </div>
      <FormatoFichaForm templateName={getFichaTemplateName(institutionId)} markers={FICHA_TEMPLATE_MARKERS} model={getFichaModel(institutionId)} />
      <FormatoSeguimientoForm modelo={seguimiento.modelo} lema={seguimiento.lema} />
      <FormatoInformeCasoForm activo={informeCasoActivo(institutionId)} />
      <FormatoDerivacionForm activo={derivacionInstitucionalActiva(institutionId)} />
      <FormatoPlanAtencionForm activo={planAtencionInstitucionalActivo(institutionId)} />
      <FormatoPlanRestitucionForm activo={planRestitucionInstitucionalActivo(institutionId)} />
      <h2 className="text-base font-semibold pt-2">Entrevista a estudiantes</h2>
      <FormatoEntrevistaForm
        initialLetterhead={format.letterhead}
        initialStructure={format.structure}
        templateName={format.templateName}
        hasLogo={!!inst?.seal_image}
      />
    </div>
  );
}
