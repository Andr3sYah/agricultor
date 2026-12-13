import { listSipsaReferences } from "../sipsa/sipsa-queries";
import { cashCsv, cashReport, period } from "../business/cash";
import { applyPayment, recordSale, voidSale, SaleError } from "../business/sale-service";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { OrderActor } from "./order-policy";
import { decideOrder, requestOrder } from "./order-service";
import { updateManualProductPrice } from "@/features/products/product-price-audit";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testDatabaseUrl);

function assertDisposableLocalDatabase(connectionString: string): void {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("TEST_DATABASE_URL must be a valid PostgreSQL URL.");
  }
  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  const databaseName = decodeURIComponent(url.pathname.slice(1));

  if (
    (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
    !localHosts.has(url.hostname) ||
    !/^agricultor_test(?:_|$)/.test(databaseName)
  ) {
    throw new Error(
      "TEST_DATABASE_URL must point to a local disposable agricultor_test database.",
    );
  }
}

function newIdempotencyKey(): string {
  return randomBytes(32).toString("base64url");
}

describe(
  "order persistence and inventory concurrency",
  { skip: enabled ? false : "Set TEST_DATABASE_URL to run against local PostgreSQL." },
  () => {
    let database: PrismaClient;
    let pool: Pool;
    let producer: OrderActor;
    let buyerOne: OrderActor;
    let buyerTwo: OrderActor;
    let reservedProductId: string;
    let contestedProductId: string;
    let idempotentProductId: string;
    let fixtureUserIds: string[] = [];
    const requestOrderWithoutEmail = (
      actor: OrderActor,
      input: Record<string, unknown>,
    ) =>
      requestOrder(actor, input, database, {
        appBaseUrl: "https://agricultor.example.test",
        sendEmail: async () => {},
      });
    const decideOrderWithoutEmail = (
      actor: OrderActor,
      orderId: string,
      decision: string,
    ) =>
      decideOrder(actor, orderId, decision, database, {
        appBaseUrl: "https://agricultor.example.test",
        sendEmail: async () => {},
      });

    before(async () => {
      assertDisposableLocalDatabase(testDatabaseUrl!);
      pool = new Pool({ connectionString: testDatabaseUrl });
      database = new PrismaClient({ adapter: new PrismaPg(pool) });
      await database.$connect();

      const suffix = randomUUID();
      producer = { userId: `order-test-producer-${suffix}`, roles: ["PRODUCER"] };
      buyerOne = { userId: `order-test-buyer-one-${suffix}`, roles: ["BUYER"] };
      buyerTwo = { userId: `order-test-buyer-two-${suffix}`, roles: ["BUYER"] };
      fixtureUserIds = [producer.userId, buyerOne.userId, buyerTwo.userId];

      await database.user.createMany({
        data: fixtureUserIds.map((id) => ({
          id,
          name: "Prueba de integración",
          email: `${id}@example.test`,
          emailVerified: true,
        })),
      });
      await database.userRole.createMany({
        data: [
          { userId: producer.userId, role: "PRODUCER" },
          { userId: buyerOne.userId, role: "BUYER" },
          { userId: buyerTwo.userId, role: "BUYER" },
        ],
      });

      const productFields = {
        ownerId: producer.userId,
        name: "Producto de prueba",
        category: "OTHER",
        unit: "KG",
        priceCOP: 1000,
        municipality: "Local",
        isPublished: true,
        priceReferenceEnabled: true,
      };
      const reservedProduct = await database.product.create({
        data: {
          ...productFields,
          availableQuantity: new Prisma.Decimal("5"),
        },
        select: { id: true },
      });
      const contestedProduct = await database.product.create({
        data: {
          ...productFields,
          name: "Última unidad",
          availableQuantity: new Prisma.Decimal("1"),
        },
        select: { id: true },
      });
      const idempotentProduct = await database.product.create({
        data: {
          ...productFields,
          name: "Producto idempotente",
          availableQuantity: new Prisma.Decimal("5"),
        },
        select: { id: true },
      });
      reservedProductId = reservedProduct.id;
      contestedProductId = contestedProduct.id;
      idempotentProductId = idempotentProduct.id;
    });

    after(async () => {
      if (database) {
        if (fixtureUserIds.length > 0) {
          await database.user.deleteMany({
            where: { id: { in: fixtureUserIds } },
          });
        }
        await database.$disconnect();
        await pool.end();
      }
    });

    async function saleFixture() {
      const item = await database.product.create({ data: {
        ownerId: producer.userId, name: "Papa", category: "OTHER", municipality: "Local",
        unit: "KG", priceCOP: 1000, availableQuantity: "1", isPublished: true,
      } });
      const input = {
        operation: randomUUID(), customer: "", channel: "Plaza", method: "Efectivo", date: "2025-01-01",
        received: "1000", freight: "", discount: "",
        lines: [{ item: { id: item.id, name: item.name, unit: item.unit, stock: "999", priceCOP: 1000 }, quantity: "1", price: "1000" }],
      };
      const read = () => database.product.findUniqueOrThrow({ where: { id: item.id } });
      return { input, read, item };
    }

    it("only re-arms a dismissed alert after restocking and resets on unit changes", async () => {
      const { item } = await saleFixture();
      const productId = item.id;
      await database.stockWatch.create({ data: { productId, minimum: "0.5" } });
      const read = () => database.stockWatch.findUniqueOrThrow({ where: { productId } });
      const stock = (availableQuantity: string) => database.product.update({ where: { id: productId }, data: { availableQuantity } });
      assert.equal((await read()).triggeredAt, null);
      await stock("0.5");
      const first = await read();
      assert.ok(first.triggeredAt);
      await database.stockWatch.update({ where: { productId }, data: { dismissed: true } });
      await stock("0.1");
      await stock("0");
      assert.deepEqual(await read(), { ...first, dismissed: true });
      await stock("1");
      assert.equal((await read()).triggeredAt, null);
      await stock("0");
      assert.ok((await read()).triggeredAt);
      assert.equal((await read()).dismissed, false);
      await database.product.update({ where: { id: productId }, data: { unit: "UNIT" } });
      assert.equal(await database.stockWatch.count({ where: { productId } }), 0);
    });

    it("paginates a thousand cash movements without truncating Colombia totals or CSV", async () => {
      const ownerId = producer.userId;
      const dates = period("2024-03-01","2024-03-31")!;
      await database.cashEntry.createMany({ data: Array.from({ length: 1000 }, (_,i) => ({
        ownerId, operation: randomUUID(), income: i % 4 === 0, amount: BigInt(1000),
        day: new Date("2024-03-31"), category: "Transporte", crop: "Papa capira",
      })) });
      const first = await cashReport(database, ownerId, dates, 1);
      const last = await cashReport(database, ownerId, dates, 50);
      const full = await cashReport(database, ownerId, dates);
      assert.equal(first.entries.length, 21);
      assert.equal(last.entries.length, 20);
      assert.deepEqual(first.entries.slice(0,20), full.entries.slice(0,20));
      assert.deepEqual(last.entries, full.entries.slice(-20));
      assert.equal(first.summary["Flujo neto"], BigInt(-500000));
      assert.deepEqual(last.summary, full.summary);
      assert.equal(full.days.length, 1);
      assert.equal(cashCsv(full).split("Papa capira").length - 1, 1000);
    });

    it("returns the latest Papa Capira reference per market and handles empty and excessive pages", async () => {
      const marker = randomUUID();
      const filters = { product: "Papa Capira", variety: "", presentation: marker, market: "",
        from: null, through: null, freshness: "all" as const };
      const markets = ["Medellín, Central Mayorista de Antioquia", "Pasto, El Potrerillo",
        ...Array.from({ length: 24 }, (_,i) => "Mercado de prueba " + i)];
      try {
        await database.sipsaPriceReference.createMany({ data: markets.flatMap(market =>
          [1,2].map(day => ({
            fingerprint: randomUUID(), productName: "Papa", variety: "Capira", presentation: marker,
            market, unit: "KG", priceCOP: day * 1000, source: "TEST", sourceUrl: "https://example.test",
            observedAt: new Date(Date.UTC(2024, 1, day)),
          }))) });
        const first = await listSipsaReferences({ filters, page: 1 }, database);
        assert.equal(first.total, 26);
        assert.equal(first.rows.length, 25);
        const last = await listSipsaReferences({ filters, page: Number.MAX_SAFE_INTEGER }, database);
        assert.equal(last.currentPage, 2);
        assert.equal(last.rows.length, 1);
        for (const row of [...first.rows,...last.rows]) {
          assert.equal(row.priceCOP, 2000);
          assert.equal(row.observedAt.toISOString().slice(0,10), "2024-02-02");
        }
        const empty = await listSipsaReferences({ filters: { ...filters, market: "Sin registros" }, page: 5 }, database);
        assert.deepEqual(empty, { rows: [], total: 0, currentPage: 1, totalPages: 1 });
      } finally {
        await database.sipsaPriceReference.deleteMany({ where: { presentation: marker, source: "TEST" } });
      }
    });

    it("reconciles Bogotá month boundaries, freight, discounts, unpaid orders and later receipts", async () => {
      const ownerId = producer.userId;
      const { input } = await saleFixture();
      const client = await database.businessCustomer.create({ data: { ownerId, name: "Local" } });
      const saleId = await recordSale(database, ownerId, {
        ...input, date: "2024-01-31", received: "200", freight: "300", discount: "100", customerId: client.id,
      });
      const first = new Date("2024-02-01T04:59:59.999Z");
      const next = new Date("2024-02-01T05:00:00Z");
      const paymentId = await applyPayment(database, ownerId, { saleId, reference: randomUUID(), method: "Efectivo", amount: "400" });
      await database.salePayment.update({ where: { id: paymentId }, data: { createdAt: next } });
      const order = { buyerId: buyerOne.userId, producerId: ownerId, productName: "Papa", unit: "BULTO", requestedQuantity: "2", priceCOP: 1000 };
      await database.order.create({ data: { ...order, status: "ACCEPTED", decidedAt: first,
        deliveryDetails: { create: { method: "SHIPPING", when: "Hoy", place: "Local", costCOP: 500 } },
        paymentReceipt: { create: { method: "TRANSFER", amountCOP: BigInt(2500), confirmedAt: next } },
      } });
      await database.order.create({ data: { ...order, status: "PENDING", createdAt: first } });
      const entry = { ownerId, day: new Date("2024-01-31"), category: '=SUM(1;2)', amount: BigInt(300), income: false };
      await database.cashEntry.createMany({ data: [
        { ...entry, operation: randomUUID() },
        { ...entry, operation: randomUUID(), voidedAt: next },
        { ...entry, operation: randomUUID(), ownerId: buyerOne.userId },
      ] });
      assert.equal(period("2024-01-01","2024-02-01"), null);
      assert.equal(period("2024-02-30","2024-02-30"), null);
      const jan = await cashReport(database, ownerId, period("2024-01-01","2024-01-31")!);
      assert.equal(jan.summary["Ventas totales"], BigInt(3700));
      assert.equal(jan.summary["Flujo neto"], BigInt(-100));
      assert.equal(jan.summary["Por cobrar hoy de estas ventas"], BigInt(600));
      assert.equal(jan.products.length, 2);
      assert.equal(jan.entries.length, 2);
      assert.ok(cashCsv(jan).includes("'=SUM(1;2)"));
      const feb = await cashReport(database, ownerId, period("2024-02-01","2024-02-29")!);
      assert.equal(feb.summary["Ventas totales"], BigInt(0));
      assert.equal(feb.summary["Flujo neto"], BigInt(2900));
      assert.equal(feb.days[0][0], "2024-02-01");
    });

    it("protects credit across sellers, retries, archived customers and concurrent payments", async () => {
      const { input } = await saleFixture();
      const owner = producer.userId;
      const client = await database.businessCustomer.create({ data: { ownerId: owner, name: "Ana" } });
      const other = await database.businessCustomer.create({ data: { ownerId: buyerOne.userId, name: "Otro" } });
      input.received = "0";
      input.lines[0].price = "300000";
      await assert.rejects(recordSale(database, owner, input), SaleError);
      await assert.rejects(recordSale(database, owner, { ...input, customerId: other.id }), SaleError);
      const saleId = await recordSale(database, owner, { ...input, customerId: client.id });
      await database.businessCustomer.update({ where: { id: client.id }, data: { archived: true } });
      const payment = { saleId, amount: "100000", method: "Efectivo", reference: randomUUID() };
      await assert.rejects(applyPayment(database, buyerOne.userId, payment), SaleError);
      const pay = () => applyPayment(database, owner, payment);
      const [first, replay] = await Promise.all([pay(), pay()]);
      assert.equal(first, replay);
      const read = () => database.externalSale.findUniqueOrThrow({ where: { id: saleId } });
      const sale = await read();
      assert.equal(sale.total - sale.received, BigInt(200000));
      await assert.rejects(applyPayment(database, owner, { ...payment, amount: "1" }), SaleError);
      const settle = () => applyPayment(database, owner, { ...payment, amount: "200000", reference: randomUUID() });
      const attempts = await Promise.allSettled([settle(), settle()]);
      assert.equal(attempts.filter(r => r.status === "fulfilled").length, 1);
      assert.equal((await read()).received, sale.total);
      await assert.rejects(voidSale(database, owner, saleId), SaleError);
    });

    it("replays one external sale, rejects altered retries and restores stock once", async () => {
      const { input, read, item } = await saleFixture();
      const sell = () => recordSale(database, producer.userId, input);
      await assert.rejects(recordSale(database, buyerOne.userId, input), SaleError);
      await assert.rejects(recordSale(database, producer.userId, { ...input, received: "1" }), SaleError);
      const [id, retry] = await Promise.all([sell(), sell()]);
      assert.equal(id, retry);
      assert.equal(id, await sell());
      await assert.rejects(recordSale(database, producer.userId, { ...input, customer: "otro" }), SaleError);
      assert.equal((await read()).availableQuantity.toString(), "0");
      const undo = () => voidSale(database, producer.userId, id);
      await assert.rejects(voidSale(database, buyerOne.userId, id), SaleError);
      await database.product.update({ where: { id: item.id }, data: { unit: "BULTO" } });
      await assert.rejects(undo(), SaleError);
      await database.product.update({ where: { id: item.id }, data: { unit: "KG" } });
      const results = await Promise.allSettled([undo(), undo()]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      assert.equal((await read()).availableQuantity.toString(), "1");
      await assert.rejects(sell(), SaleError);
    });

    it("prevents overselling and rejects the entire basket on shortage", async () => {
      const a = await saleFixture();
      const b = await saleFixture();
      const sell = () => recordSale(database, producer.userId, { ...b.input, operation: randomUUID() });
      const results = await Promise.allSettled([sell(), sell()]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      await assert.rejects(recordSale(database, producer.userId, {
        ...a.input, lines: [...a.input.lines, ...b.input.lines], received: "2000",
      }), SaleError);
      assert.equal((await a.read()).availableQuantity.toString(), "1");
      assert.equal((await b.read()).availableQuantity.toString(), "0");
    });

    it("lets only an order or an external sale take the final unit", async () => {
      const { item, read, input } = await saleFixture();
      const [order, sold] = await Promise.all([
        requestOrderWithoutEmail(buyerOne, { productId: item.id, quantity: "1", expectedUnit: "KG",
          expectedPriceCOP: "1000", idempotencyKey: newIdempotencyKey() }),
        recordSale(database, producer.userId, input).then(() => true, error => {
          assert.ok(error instanceof SaleError);
          return false;
        }),
      ]);
      assert.notEqual(order.ok, sold);
      const stock = await read();
      assert.equal(stock.availableQuantity.toString(), "0");
      assert.equal(stock.reservedQuantity.toString(), order.ok ? "1" : "0");
    });

    it("records the price date independently of stock and publication", async () => {
      const product = await database.product.create({
        data: {
          ownerId: producer.userId,
          name: "Precio del día",
          category: "OTHER",
          unit: "KG",
          priceCOP: 1000,
          municipality: "Local",
          availableQuantity: "5",
        },
      });
      const where = { id: product.id };
      const readPriceDate = async () => {
        const result = await pool.query<{ priceDate: string | null }>(
          'SELECT "priceUpdatedAt"::text AS "priceDate" FROM "Product" WHERE id = $1',
          [product.id],
        );
        return result.rows[0].priceDate;
      };
      assert.ok(await readPriceDate(), "A new product has a price date.");

      // Reproduce a row created before the migration, with no known price date.
      await pool.query('UPDATE "Product" SET "priceUpdatedAt" = NULL WHERE id = $1', [
        product.id,
      ]);
      await database.product.update({
        where,
        data: { availableQuantity: "4", isPublished: true, priceCOP: 1000, unit: "KG" },
      });
      assert.equal(await readPriceDate(), null);

      await database.product.update({ where, data: { priceCOP: 1250 } });
      const firstPriceDate = await readPriceDate();
      assert.ok(firstPriceDate, "Changing the price records a date.");
      await database.product.update({ where, data: { availableQuantity: "3" } });
      assert.equal(await readPriceDate(), firstPriceDate);

      // Use a fixed prior date so the assertion does not depend on clock precision.
      await pool.query(
        'UPDATE "Product" SET "priceUpdatedAt" = TIMESTAMP \'2000-01-01 00:00:00\' WHERE id = $1',
        [product.id],
      );
      await database.product.update({ where, data: { unit: "BULTO" } });
      assert.ok((await readPriceDate())! > "2000-01-01 00:00:00");
    });

    it("keeps manual-review products reservable at the seller's published price", async () => {
      const staleUnit = await requestOrderWithoutEmail(buyerOne, {
        productId: reservedProductId,
        quantity: "2.5",
        expectedUnit: "BULTO",
        expectedPriceCOP: "1000",
        idempotencyKey: newIdempotencyKey(),
      });
      assert.deepEqual(staleUnit, { ok: false, code: "offer-changed" });
      const inventoryBeforeRequest = await database.product.findUniqueOrThrow({
        where: { id: reservedProductId },
      });
      assert.ok(inventoryBeforeRequest.availableQuantity.equals("5"));
      assert.ok(inventoryBeforeRequest.reservedQuantity.equals("0"));

      const request = await requestOrderWithoutEmail(
        buyerOne,
        {
          productId: reservedProductId,
          expectedUnit: "KG",
          expectedPriceCOP: "1000",
          quantity: "2.5",
          idempotencyKey: newIdempotencyKey(),
        },
      );
      assert.equal(request.ok, true);
      if (!request.ok) return;

      const pendingOrder = await database.order.findUniqueOrThrow({
        where: { id: request.orderId },
        include: { history: true },
      });
      assert.equal(pendingOrder.status, "PENDING");
      assert.equal(pendingOrder.priceCOP, 1000);
      assert.equal(pendingOrder.history.length, 1);
      assert.ok(pendingOrder.requestedQuantity.equals("2.5"));

      const reserved = await database.product.findUniqueOrThrow({
        where: { id: reservedProductId },
      });
      assert.ok(reserved.availableQuantity.equals("2.5"));
      assert.ok(reserved.reservedQuantity.equals("2.5"));

      const decisions = await Promise.all([
        decideOrderWithoutEmail(producer, request.orderId, "REJECTED"),
        decideOrderWithoutEmail(producer, request.orderId, "REJECTED"),
      ]);
      assert.deepEqual(decisions.map(({ ok }) => ok), [true, true]);
      const retriedDecision = await decideOrderWithoutEmail(
        producer,
        request.orderId,
        "REJECTED",
      );
      assert.equal(retriedDecision.ok, true);
      const oppositeDecision = await decideOrderWithoutEmail(
        producer,
        request.orderId,
        "ACCEPTED",
      );
      assert.deepEqual(oppositeDecision, {
        ok: false,
        code: "already-decided",
      });

      const rejectedOrder = await database.order.findUniqueOrThrow({
        where: { id: request.orderId },
        include: { history: true },
      });
      assert.equal(rejectedOrder.status, "REJECTED");
      assert.equal(rejectedOrder.history.length, 2);

      const restored = await database.product.findUniqueOrThrow({
        where: { id: reservedProductId },
      });
      assert.ok(restored.availableQuantity.equals("5"));
      assert.ok(restored.reservedQuantity.equals("0"));
    });

    it("does not create an order or reserve inventory for a price-to-be-agreed offer", async () => {
      const product = await database.product.create({
        data: {
          ownerId: producer.userId,
          name: "Oferta para acordar precio",
          category: "OTHER",
          unit: "KG",
          municipality: "Local",
          isPublished: true,
          pricingType: "NEGOTIABLE",
          priceCOP: null,
          availableQuantity: new Prisma.Decimal("4"),
        },
        select: { id: true },
      });

      const request = await requestOrderWithoutEmail(buyerOne, {
        productId: product.id,
        expectedUnit: "KG",
        expectedPriceCOP: "",
        quantity: "1",
        idempotencyKey: newIdempotencyKey(),
      });
      assert.deepEqual(request, { ok: false, code: "price-unavailable" });
      assert.equal(
        await database.order.count({ where: { productId: product.id } }),
        0,
      );
      const unchanged = await database.product.findUniqueOrThrow({
        where: { id: product.id },
      });
      assert.ok(unchanged.availableQuantity.equals("4"));
      assert.ok(unchanged.reservedQuantity.equals("0"));

      await database.product.update({
        where: { id: product.id },
        data: { pricingType: "FIXED", priceCOP: 1500 },
      });
      const pricedRequest = await requestOrderWithoutEmail(buyerOne, {
        productId: product.id,
        expectedUnit: "KG",
        expectedPriceCOP: "1500",
        quantity: "1",
        idempotencyKey: newIdempotencyKey(),
      });
      assert.equal(pricedRequest.ok, true);

      await database.product.update({
        where: { id: product.id },
        data: { pricingType: "NEGOTIABLE", priceCOP: null },
      });
      const requestAfterEdit = await requestOrderWithoutEmail(buyerOne, {
        productId: product.id,
        expectedUnit: "KG",
        expectedPriceCOP: "1500",
        quantity: "1",
        idempotencyKey: newIdempotencyKey(),
      });
      assert.deepEqual(requestAfterEdit, {
        ok: false,
        code: "price-unavailable",
      });
      assert.equal(
        await database.order.count({ where: { productId: product.id } }),
        1,
      );
    });

    it("audits manual price changes once and enforces owner and expected-price checks", async () => {
      const product = await database.product.create({
        data: {
          ownerId: producer.userId,
          name: "Precio con historial",
          category: "OTHER",
          unit: "KG",
          priceCOP: 1000,
          municipality: "Local",
          availableQuantity: "2",
        },
        select: { id: true },
      });
      const observedAt = new Date("2026-11-24T12:00:00.000Z");
      const input = {
        productId: product.id,
        unit: "KG",
        expectedPriceCOP: 1000,
        newPriceCOP: 1250,
      };

      const attempts = await Promise.all([
        updateManualProductPrice(producer, input, database, observedAt),
        updateManualProductPrice(producer, input, database, observedAt),
      ]);
      assert.equal(attempts.every(({ ok }) => ok), true);
      assert.equal(
        attempts.filter((result) => result.ok && result.changed).length,
        1,
      );
      assert.deepEqual(
        await updateManualProductPrice(producer, input, database, observedAt),
        { ok: true, changed: false },
      );
      assert.deepEqual(
        await updateManualProductPrice(
          buyerOne,
          { ...input, newPriceCOP: 1300 },
          database,
          observedAt,
        ),
        { ok: false, code: "unauthorized" },
      );
      assert.deepEqual(
        await updateManualProductPrice(
          { userId: buyerOne.userId, roles: ["PRODUCER"] },
          { ...input, newPriceCOP: 1300 },
          database,
          observedAt,
        ),
        { ok: false, code: "not-found" },
      );
      assert.deepEqual(
        await updateManualProductPrice(
          producer,
          { ...input, expectedPriceCOP: 1000, newPriceCOP: 1300 },
          database,
          observedAt,
        ),
        { ok: false, code: "conflict" },
      );

      const changes = await database.productPriceChange.findMany({
        where: { productId: product.id },
      });
      assert.equal(changes.length, 1);
      assert.equal(changes[0].oldPriceCOP, 1000);
      assert.equal(changes[0].newPriceCOP, 1250);
      assert.equal(changes[0].source, "PRODUCER_MANUAL");
      assert.equal(changes[0].observedAt.toISOString(), observedAt.toISOString());
      assert.equal(changes[0].appliedAt.toISOString(), observedAt.toISOString());
      assert.equal(changes[0].actorId, producer.userId);
      assert.equal(
        changes[0].reason,
        "Precio confirmado manualmente por el productor.",
      );
    });

    it("replays concurrent requests by buyer key without reserving twice", async () => {
      const idempotencyKey = newIdempotencyKey();
      const requests = await Promise.all([
        requestOrderWithoutEmail(
          buyerOne,
          {
            productId: idempotentProductId,
            expectedUnit: "KG",
            expectedPriceCOP: "1000",
            quantity: "2",
            idempotencyKey,
          },
        ),
        requestOrderWithoutEmail(
          buyerOne,
          {
            productId: idempotentProductId,
            expectedUnit: "KG",
            expectedPriceCOP: "1000",
            quantity: "2,000",
            idempotencyKey,
          },
        ),
      ]);

      assert.equal(requests[0].ok, true);
      assert.equal(requests[1].ok, true);
      if (!requests[0].ok || !requests[1].ok) return;
      assert.equal(requests[0].orderId, requests[1].orderId);
      assert.equal(
        await database.orderNotification.count({
          where: { orderId: requests[0].orderId, type: "REQUEST_CREATED" },
        }),
        1,
      );

      const replay = await requestOrderWithoutEmail(
        buyerOne,
        {
          productId: idempotentProductId,
          expectedUnit: "KG",
          expectedPriceCOP: "1000",
          quantity: "2.000",
          idempotencyKey,
        },
      );
      assert.deepEqual(replay, requests[0]);

      const differentBuyerRequest = await requestOrderWithoutEmail(
        buyerTwo,
        {
          productId: idempotentProductId,
          expectedUnit: "KG",
          expectedPriceCOP: "1000",
          quantity: "1",
          idempotencyKey,
        },
      );
      assert.equal(differentBuyerRequest.ok, true);
      if (!differentBuyerRequest.ok) return;
      assert.notEqual(differentBuyerRequest.orderId, requests[0].orderId);

      const conflictingPayload = await requestOrderWithoutEmail(
        buyerOne,
        {
          productId: idempotentProductId,
          expectedUnit: "KG",
          expectedPriceCOP: "1000",
          quantity: "2.5",
          idempotencyKey,
        },
      );
      assert.deepEqual(conflictingPayload, {
        ok: false,
        code: "idempotency-conflict",
      });

      assert.equal(
        await database.order.count({
          where: { buyerId: buyerOne.userId, productId: idempotentProductId },
        }),
        1,
      );
      const buyerOrder = await database.order.findUniqueOrThrow({
        where: { id: requests[0].orderId },
        include: { history: true },
      });
      assert.equal(buyerOrder.history.length, 1);
      const product = await database.product.findUniqueOrThrow({
        where: { id: idempotentProductId },
      });
      assert.ok(product.availableQuantity.equals("2"));
      assert.ok(product.reservedQuantity.equals("3"));
    });

    it("allows only one concurrent request for the final unit", async () => {
      const requests = await Promise.all([
        requestOrderWithoutEmail(
          buyerOne,
          {
            productId: contestedProductId,
            expectedUnit: "KG",
            expectedPriceCOP: "1000",
            quantity: "1",
            idempotencyKey: newIdempotencyKey(),
          },
        ),
        requestOrderWithoutEmail(
          buyerTwo,
          {
            productId: contestedProductId,
            expectedUnit: "KG",
            expectedPriceCOP: "1000",
            quantity: "1",
            idempotencyKey: newIdempotencyKey(),
          },
        ),
      ]);
      const successful = requests.filter((request) => request.ok);

      assert.equal(successful.length, 1);
      assert.equal(
        requests.filter(
          (request) => !request.ok && request.code === "unavailable",
        ).length,
        1,
      );

      const product = await database.product.findUniqueOrThrow({
        where: { id: contestedProductId },
      });
      assert.ok(product.availableQuantity.equals("0"));
      assert.ok(product.reservedQuantity.equals("1"));

      const [request] = successful;
      if (request.ok) {
        const accepted = await decideOrderWithoutEmail(
          producer,
          request.orderId,
          "ACCEPTED",
        );
        assert.equal(accepted.ok, true);
        const acceptedInventory = await database.product.findUniqueOrThrow({
          where: { id: contestedProductId },
        });
        assert.ok(acceptedInventory.availableQuantity.equals("0"));
        assert.ok(acceptedInventory.reservedQuantity.equals("0"));
      }
    });
  },
);
