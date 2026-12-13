import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { SipsaPriceTableRow } from "./sipsa-price-table";
import { SIPSA_PRICE_FRESHNESS_HOURS } from "./sipsa-prices";

export const SIPSA_PAGE_SIZE = 25;

export type SipsaReferenceFilters = {
  product: string;
  variety: string;
  presentation: string;
  market: string;
  from: Date | null;
  through: Date | null;
  freshness: "all" | "recent" | "stale";
};

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function buildSipsaReferenceWhere(filters: SipsaReferenceFilters): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  for (const term of filters.product.trim().split(/\s+/).filter(Boolean)) {
    const search = `%${escapeLike(term)}%`;
    conditions.push(
      Prisma.sql`(
        "productName" ILIKE ${search} ESCAPE '\\'
        OR "variety" ILIKE ${search} ESCAPE '\\'
        OR "presentation" ILIKE ${search} ESCAPE '\\'
      )`,
    );
  }
  if (filters.variety) {
    conditions.push(
      Prisma.sql`"variety" ILIKE ${`%${escapeLike(filters.variety)}%`} ESCAPE '\\'`,
    );
  }
  if (filters.presentation) {
    conditions.push(
      Prisma.sql`"presentation" ILIKE ${`%${escapeLike(filters.presentation)}%`} ESCAPE '\\'`,
    );
  }
  if (filters.market) conditions.push(Prisma.sql`"market" = ${filters.market}`);
  if (filters.from) conditions.push(Prisma.sql`"observedAt" >= ${filters.from}`);
  if (filters.through) conditions.push(Prisma.sql`"observedAt" <= ${filters.through}`);
  return conditions.length ? Prisma.join(conditions, " AND ") : Prisma.sql`TRUE`;
}

function freshnessWhere(filters: SipsaReferenceFilters, now: Date): Prisma.Sql {
  if (filters.freshness === "all") return Prisma.empty;
  const threshold = new Date(
    now.getTime() - SIPSA_PRICE_FRESHNESS_HOURS * 60 * 60 * 1000,
  );
  return filters.freshness === "recent"
    ? Prisma.sql`WHERE "observedAt" >= ${threshold}`
    : Prisma.sql`WHERE "observedAt" < ${threshold}`;
}

function latestCte(where: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    WITH latest AS (
      SELECT DISTINCT ON (
        "productName", "market", "variety", "presentation", "unit"
      )
        "id", "productName", "sourceCategory", "variety", "presentation",
        "market", "unit", "priceCOP", "minPriceCOP", "maxPriceCOP",
        "source", "sourceUrl", "observedAt"
      FROM "SipsaPriceReference"
      WHERE ${where}
      ORDER BY
        "productName", "market", "variety", "presentation", "unit",
        "observedAt" DESC
    )
  `;
}

export async function getSipsaReferenceOptions() {
  const [products, markets] = await Promise.all([
    prisma.$queryRaw<Array<{ productName: string }>>`
      SELECT DISTINCT concat_ws(' ', "productName", nullif("variety", '')) AS "productName"
      FROM "SipsaPriceReference"
      ORDER BY "productName"
      LIMIT 2000
    `,
    prisma.$queryRaw<Array<{ market: string }>>`
      SELECT DISTINCT "market"
      FROM "SipsaPriceReference"
      ORDER BY "market"
      LIMIT 500
    `,
  ]);
  return {
    products: products.map(({ productName }) => productName),
    markets: markets.map(({ market }) => market),
  };
}

export async function listSipsaReferences({
  filters,
  page,
  now = new Date(),
}: {
  filters: SipsaReferenceFilters;
  page: number;
  now?: Date;
}, database = prisma) {
  const cte = latestCte(buildSipsaReferenceWhere(filters));
  const currentFilter = freshnessWhere(filters, now);
  // One snapshot for the count and the page, including out-of-range requests.
  const requested = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const data = await database.$queryRaw<Array<SipsaPriceTableRow & { total: bigint }>>(
    Prisma.sql`${cte},
      filtered AS MATERIALIZED (SELECT * FROM latest ${currentFilter}),
      tally AS (SELECT COUNT(*) AS total FROM filtered)
      SELECT filtered.*, tally.total FROM filtered CROSS JOIN tally
      ORDER BY "productName", "variety" NULLS FIRST, "presentation" NULLS FIRST, "market", "unit"
      LIMIT ${SIPSA_PAGE_SIZE}
      OFFSET (SELECT LEAST(${requested}::bigint - 1, (total - 1) / ${SIPSA_PAGE_SIZE}::bigint) * ${SIPSA_PAGE_SIZE} FROM tally)
    `,
  );
  const total = Number(data[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / SIPSA_PAGE_SIZE));
  const rows = data.map(({ total: count, ...row }) => {
    // Keep the PostgreSQL bigint out of the serializable price rows.
    void count;
    return row;
  });
  return { rows, total, currentPage: Math.min(requested, totalPages), totalPages };
}
