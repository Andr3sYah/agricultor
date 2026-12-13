"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createProduct, updateProduct, type ProductFormState } from "./product-actions";
import { readProductDraft, writeProductDraft } from "./product-draft";
import { ProductPhotoUploader } from "./product-photo-uploader";
import { PRODUCT_CATEGORIES, PRODUCT_UNITS } from "./product-validation";

export type ProductFormValues = {
  id?: string;
  description?: string | null;
  photoTwo?: string | null;
  photoThree?: string | null;
  name: string;
  category: string;
  availableQuantity: string;
  unit: string;
  pricingType: "FIXED" | "NEGOTIABLE";
  priceCOP: string;
  municipality: string;
  photoUrl?: string | null;
  isPublished?: boolean;
};

const initialState: ProductFormState = {};

type ProductFormProps = {
  product?: ProductFormValues;
  unitLocked?: boolean;
  allowSell?: boolean;
  sellerMunicipality?: string;
  sellerDepartment?: string;
  draftStorageKey?: string;
};

export function ProductForm({
  product,
  unitLocked = false,
  allowSell = false,
  sellerMunicipality = "",
  sellerDepartment = "",
  draftStorageKey = "",
}: ProductFormProps) {
  const [state, action, pending] = useActionState(
    product ? updateProduct : createProduct,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [selectedPricingType, setSelectedPricingType] = useState(
    product?.pricingType ?? "FIXED",
  );
  const [searchName, setSearchName] = useState<string>();
  const editing = Boolean(product);
  const values = state.values ?? product;
  const pricingType = selectedPricingType;
  const storageKey = draftStorageKey
    ? `agricultor:product-draft:${draftStorageKey}`
    : "";

  useEffect(() => {
    const form = formRef.current;
    if (!form || editing || !storageKey) return;

    const draft = readProductDraft(sessionStorage, storageKey);
    if (draft) {
      for (const [field, value] of Object.entries(draft)) {
        if (field === "municipality" && sellerMunicipality) continue;
        if (field === "pricingType") {
          if (value === "FIXED" || value === "NEGOTIABLE") {
            const radio = form.querySelector<HTMLInputElement>(
              `input[name="pricingType"][value="${value}"]`,
            );
            if (radio && !radio.checked) radio.click();
          }
          continue;
        }
        const input = form.elements.namedItem(field);
        if (
          input instanceof HTMLInputElement ||
          input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement
        ) {
          input.value = value;
          if (field === "name") input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    }

    const saveDraft = () => {
      writeProductDraft(sessionStorage, storageKey, new FormData(form));
    };
    form.addEventListener("input", saveDraft);
    form.addEventListener("change", saveDraft);
    form.addEventListener("submit", saveDraft);
    return () => {
      form.removeEventListener("input", saveDraft);
      form.removeEventListener("change", saveDraft);
      form.removeEventListener("submit", saveDraft);
    };
  }, [editing, sellerMunicipality, storageKey]);

  useEffect(() => {
    if (state.createdProductId && storageKey) {
      sessionStorage.removeItem(storageKey);
    }
  }, [state.createdProductId, storageKey]);

  return (
    <>
    <form action={action} className="mt-6 space-y-5" id="formulario-producto" ref={formRef}>
      {product?.id && <input name="productId" type="hidden" value={product.id} />}
      <div>
        <label className="block text-sm font-medium" htmlFor="name">
          Nombre del producto
        </label>
        <input
          aria-describedby={state.fieldErrors?.name ? "name-error" : undefined}
          aria-invalid={Boolean(state.fieldErrors?.name)}
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3"
          defaultValue={values?.name ?? ""}
          id="name" onInput={event => setSearchName(event.currentTarget.value)}
          maxLength={100}
          minLength={2}
          name="name"
          required
        />
        {state.fieldErrors?.name && (
          <p className="mt-1 text-sm text-red-800" id="name-error">
            {state.fieldErrors.name}
          </p>
        )}
      </div>
      <div>
        <label className="block text-sm font-medium">Descripción breve (opcional)
          <textarea className="mt-2 w-full rounded-xl border border-border p-3" name="description" maxLength={350}
            placeholder="Variedad, cosecha, peso por bulto o forma de entrega" defaultValue={values?.description ?? ""} />
        </label>
        {state.fieldErrors?.description && <p role="alert">{state.fieldErrors.description}</p>}
      </div>
      <div>
        <label className="block text-sm font-medium" htmlFor="category">
          Categoría
        </label>
        <select
          aria-describedby={state.fieldErrors?.category ? "category-error" : undefined}
          aria-invalid={Boolean(state.fieldErrors?.category)}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
          defaultValue={values?.category ?? ""}
          id="category"
          key={values?.category}
          name="category"
          required
        >
          <option value="">Elige una categoría</option>
          {PRODUCT_CATEGORIES.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
        {state.fieldErrors?.category && (
          <p className="mt-1 text-sm text-red-800" id="category-error">
            {state.fieldErrors.category}
          </p>
        )}
      </div>
      <div>
        <label className="block text-sm font-medium" htmlFor="availableQuantity">
          Cantidad disponible
        </label>
        <input
          aria-describedby={
            state.fieldErrors?.availableQuantity
              ? "quantity-hint quantity-error"
              : "quantity-hint"
          }
          aria-invalid={Boolean(state.fieldErrors?.availableQuantity)}
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3"
          defaultValue={values?.availableQuantity ?? ""}
          id="availableQuantity"
          inputMode="decimal"
          maxLength={13}
          name="availableQuantity"
          required
          type="text"
        />
        <p className="mt-1 text-sm text-slate-600" id="quantity-hint">
          Para vender 6 bultos, escribe 6 y elige Bulto como unidad.
          <button type="button" className="block min-h-11 font-bold text-primary underline" onClick={() => {
            const input = formRef.current?.querySelector<HTMLInputElement>("#availableQuantity");
            if (input) {
              input.value = "0";
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.focus();
            }
          }}>Marcar como agotado</button>
          Con cero existencias la oferta queda fuera del catálogo cuando no hay reservas.
        </p>
        {state.fieldErrors?.availableQuantity && (
          <p className="mt-1 text-sm text-red-800" id="quantity-error">
            {state.fieldErrors.availableQuantity}
          </p>
        )}
      </div>
      <div>
        <label className="block text-sm font-medium" htmlFor="unit">
          Unidad de medida
        </label>
        <select
          aria-describedby={unitLocked ? "unit-locked" : state.fieldErrors?.unit ? "unit-error" : undefined}
          aria-invalid={Boolean(state.fieldErrors?.unit)}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3"
          defaultValue={(unitLocked ? product?.unit : values?.unit) ?? ""}
          disabled={unitLocked}
          id="unit"
          key={unitLocked ? product?.unit : values?.unit}
          name="unit"
          required
        >
          <option value="">Elige una unidad</option>
          {PRODUCT_UNITS.map((unit) => (
            <option key={unit.value} value={unit.value}>
              {unit.label}
            </option>
          ))}
        </select>
        {unitLocked && (
          <>
            <input name="unit" type="hidden" value={product?.unit ?? ""} />
            <p className="mt-1 text-sm text-slate-700" id="unit-locked">
              Responde los pedidos pendientes antes de cambiar la unidad de medida.
            </p>
          </>
        )}
        {state.fieldErrors?.unit && (
          <p className="mt-1 text-sm text-red-800" id="unit-error">
            {state.fieldErrors.unit}
          </p>
        )}
      </div>
      <div>
        <fieldset
          aria-describedby={
            state.fieldErrors?.pricingType ? "pricing-type-error" : undefined
          }
          aria-invalid={Boolean(state.fieldErrors?.pricingType)}
          className="space-y-3"
        >
          <legend className="block text-sm font-medium">Precio de la oferta</legend>
          <label className="flex items-start gap-3 rounded-xl border border-slate-300 p-3">
            <input
              checked={pricingType === "FIXED"}
              className="mt-1 size-4"
              name="pricingType"
              onChange={() => setSelectedPricingType("FIXED")}
              type="radio"
              value="FIXED"
            />
            <span>
              <span className="block font-medium">Indicar un precio</span>
              <span className="text-sm text-slate-600">
                Los compradores pueden enviar solicitudes con el precio publicado.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-slate-300 p-3">
            <input
              checked={pricingType === "NEGOTIABLE"}
              className="mt-1 size-4"
              name="pricingType"
              onChange={() => setSelectedPricingType("NEGOTIABLE")}
              type="radio"
              value="NEGOTIABLE"
            />
            <span>
              <span className="block font-medium">Precio a convenir</span>
              <span className="text-sm text-slate-600">
                Coordina el precio con el comprador. La negociación y el pago se hacen fuera de Agricultor.
              </span>
            </span>
          </label>
          {state.fieldErrors?.pricingType && (
            <p className="text-sm text-red-800" id="pricing-type-error">
              {state.fieldErrors.pricingType}
            </p>
          )}
        </fieldset>
      </div>
      {pricingType === "FIXED" && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-medium" htmlFor="priceCOP">
              Precio en pesos por unidad (COP)
            </label>
            <Link prefetch={false} target="_blank" rel="noreferrer"
              className="text-sm font-semibold text-emerald-900 underline underline-offset-2"
              href={`/referencias-precios?producto=${encodeURIComponent(searchName ?? values?.name ?? "")}`}
            >
              Consultar precio de referencia
            </Link>
          </div>
          <input
            aria-describedby={state.fieldErrors?.priceCOP ? "price-hint price-error" : "price-hint"}
            aria-invalid={Boolean(state.fieldErrors?.priceCOP)}
            className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3"
            defaultValue={values?.priceCOP ?? ""}
            id="priceCOP"
            inputMode="numeric"
            maxLength={16}
            name="priceCOP"
            required
            type="text"
          />
          <p className="mt-1 text-sm text-slate-600" id="price-hint">
            Por ejemplo, $2.000 si vendes cada kilo a dos mil pesos.
          </p>
          {state.fieldErrors?.priceCOP && (
            <p className="mt-1 text-sm text-red-800" id="price-error">
              {state.fieldErrors.priceCOP}
            </p>
          )}
        </div>
      )}
      {sellerMunicipality && !editing ? (
        <div>
          <p className="text-sm font-medium">Ubicación de tus ofertas</p>
          <p className="mt-1 text-slate-700">
            {sellerMunicipality}{sellerDepartment ? `, ${sellerDepartment}` : ""}
          </p>
          <input name="municipality" type="hidden" value={sellerMunicipality} />
        </div>
      ) : product ? (
        <div>
          <p className="text-sm font-medium">Municipio del producto</p>
          <p className="mt-1 text-slate-700">{product.municipality}</p>
          <input name="municipality" type="hidden" value={product.municipality} />
        </div>
      ) : <div>
        <label className="block text-sm font-medium" htmlFor="municipality">
          Municipio o localidad
        </label>
        <input
          aria-describedby={
            state.fieldErrors?.municipality ? "municipality-error" : undefined
          }
          aria-invalid={Boolean(state.fieldErrors?.municipality)}
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3"
          defaultValue={values?.municipality ?? ""}
          id="municipality"
          maxLength={100}
          minLength={2}
          name="municipality"
          required
        />
        {state.fieldErrors?.municipality && (
          <p className="mt-1 text-sm text-red-800" id="municipality-error">
            {state.fieldErrors.municipality}
          </p>
        )}
      </div>}
      <p className="text-sm text-slate-600">
        {allowSell
          ? <>Guarda en inventario para llevar el control en privado, o elige «Vender producto» para guardar y publicar la oferta en un solo paso. Para vender necesitas existencias.</>
          : "Guarda en inventario para llevar el control en privado. Completa tus datos de vendedor antes de publicar una oferta."}
      </p>
      <p className="text-xs text-slate-500">
        Foto (opcional): puedes agregarla después de publicar; vender no depende de ella.
      </p>
      {state.message && (
        <p
          className={
            state.ok ? "text-sm text-emerald-900" : "text-sm text-red-800"
          }
          role={state.ok ? "status" : "alert"}
        >
          {state.message}
        </p>
      )}
      {state.createdProductId && (
        <a
          className="inline-flex min-h-12 items-center font-semibold text-emerald-900 underline"
          href={
            state.createdProductPublished
              ? `/catalogo/${encodeURIComponent(state.createdProductId)}`
              : `#producto-${state.createdProductId}`
          }
        >
          {state.createdProductPublished
            ? "Ver oferta publicada"
            : "Ir al producto guardado en inventario"}
        </a>
      )}
      {!editing && !allowSell && (
        <p className="text-sm text-slate-700">
          Para vender, primero{" "}
          <a
            className="font-semibold text-emerald-900 underline"
            href={`/mi-cuenta/perfil-vendedor?returnTo=${encodeURIComponent("/mi-cuenta/productos?intent=sell")}`}
          >
            completa tus datos de vendedor
          </a>
          .
        </p>
      )}
      {editing ? (
        <button
          className="min-h-12 w-full rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Guardando..." : "Guardar cambios"}
        </button>
      ) : (
        <div className={allowSell ? "grid gap-3 sm:grid-cols-2" : ""}>
          <button
            className="min-h-12 rounded-xl border border-emerald-900 px-5 py-3 font-semibold text-emerald-950 hover:bg-emerald-50 disabled:opacity-60"
            disabled={pending}
            name="intent"
            type="submit"
            value="save"
          >
            {pending ? "Guardando..." : "Guardar en inventario"}
          </button>
          {allowSell && (
            <button
              className="min-h-12 rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
              disabled={pending}
              name="intent"
              type="submit"
              value="sell"
            >
              {pending ? "Publicando..." : "Vender producto"}
            </button>
          )}
        </div>
      )}
    </form>
      {product?.id ? (
        <ProductPhotoUploader
          category={
            PRODUCT_CATEGORIES.find(({ value }) => value === product.category)?.label ??
            product.category
          }
          photoUploadEnabled={product.isPublished ?? false}
          photoUrl={product.photoUrl} photoTwo={product.photoTwo} photoThree={product.photoThree}
          productId={product.id}
          productName={product.name}
        />
      ) : state.createdProductId ? (
        <ProductPhotoUploader
          category={
            PRODUCT_CATEGORIES.find(({ value }) => value === values?.category)?.label ??
            values?.category ??
            "Producto"
          }
          photoUploadEnabled={state.createdProductPublished ?? false}
          productId={state.createdProductId}
          productName={values?.name ?? "Producto"}
        />
      ) : null}
    </>
  );
}
