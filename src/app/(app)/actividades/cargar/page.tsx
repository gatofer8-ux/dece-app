import Link from "next/link";
import { requireRole } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import CargaActividadesClient from "./CargaActividadesClient";

export default async function CargarActividadesPage() {
  await requireRole(["ADMIN", "DECE"]);
  return (
    <div>
      <PageHeader
        title="Cargar actividades del equipo"
        description="Registra actividades de promoción, prevención y convivencia realizadas por profesionales que no usan SADEX. Quedan disponibles en todo el sistema: listado de actividades, reportes, seguimiento bimensual y matrices."
        action={
          <Link href="/actividades" className="btn-secondary">
            Volver a actividades
          </Link>
        }
      />
      <CargaActividadesClient />
    </div>
  );
}
