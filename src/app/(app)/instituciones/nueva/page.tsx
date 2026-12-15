import { requireRole } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { listaDistritos } from "@/lib/catalogoAmie";
import { createInstitution } from "../actions";
import CamposInstitucion from "../CamposInstitucion";

export default async function NuevaInstitucionPage() {
  await requireRole(["SUPERADMIN"]);
  return (
    <div>
      <PageHeader
        title="Nueva institución"
        description="Busca la institución por su código AMIE o su nombre: los datos se llenan solos desde el catálogo del Ministerio. El distrito define qué formatos usará."
      />
      <form action={createInstitution} className="card p-6 space-y-4 max-w-xl">
        <CamposInstitucion
          distritos={listaDistritos()}
          inicial={{ name: "", amie_code: "", district: "", district_code: "", zona: "", circuit: "", address: "" }}
        />
        <div className="flex justify-end">
          <button type="submit" className="btn-primary">Registrar institución</button>
        </div>
      </form>
    </div>
  );
}
