import Link from "next/link";
import { db } from "@/lib/db";
import { requireRole, requireInstitutionId } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { getInterviewFormat } from "@/lib/entrevistaPreguntasFormat";
import FormatoEntrevistaForm from "./FormatoEntrevistaForm";
import FormatoFichaForm from "./FormatoFichaForm";
import { getFichaModel, getFichaTemplateName } from "@/lib/studentFichaTemplateStore";
import { FICHA_TEMPLATE_MARKERS } from "@/lib/studentFichaTemplate";

export default async function FormatosDocumentosPage() {
  const session = await requireRole(["ADMIN", "DECE"]);
  const institutionId = requireInstitutionId(session);
  const format = getInterviewFormat(institutionId);
  const inst = db.prepare("SELECT seal_image FROM institutions WHERE id = ?").get(institutionId) as
    | { seal_image: string | null }
    | undefined;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link href="/institucion" className="text-xs text-brand-700 hover:underline">← Datos y Membrete Institucional</Link>
      </div>
      <PageHeader
        title="Formatos de documentos"
        description="Adapta los documentos al formato de tu institución. Vale para todos los profesionales de tu institución."
      />
      <FormatoFichaForm templateName={getFichaTemplateName(institutionId)} markers={FICHA_TEMPLATE_MARKERS} model={getFichaModel(institutionId)} />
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
