import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { canManageProducts } from "@/features/products/product-access";
import { cashCsv, cashReport, period } from "@/features/business/cash";

export async function GET(request: Request) {
  const user = await getCurrentIdentity();
  if (!user || !canManageProducts(user.roles)) return new Response(null, { status: 403 });
  const params = new URL(request.url).searchParams;
  const dates = period(params.get("desde") || "", params.get("hasta") || "");
  if (!dates) return new Response(null, { status: 400 });
  const report = await cashReport(prisma, user.userId, dates);
  return new Response(cashCsv(report), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="caja-${dates.from}-${dates.to}.csv"`,
    "Cache-Control": "private, no-store",
  } });
}
