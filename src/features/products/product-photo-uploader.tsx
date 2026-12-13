"use client";

import { useActionState } from "react";
import { ProductPhoto } from "@/features/catalog/product-photo";
import {
  uploadProductPhoto,
  type ProductPhotoUploadState,
} from "./product-actions";

// Reduce la transferencia y el almacenamiento antes de enviar a Cloudinary.
async function uploadOptimized(previous: ProductPhotoUploadState, data: FormData) {
  const file = data.get("photo");
  if (file instanceof File && file.size <= 5 * 1024 * 1024 &&
      ["image/jpeg", "image/webp", "image/png"].includes(file.type) &&
      typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (bitmap) {
      const canvas = document.createElement("canvas");
      const limit = data.get("slot") === "avatar" ? 400 : 1200;
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      if (context) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
        if (blob && blob.size < file.size) data.set("photo", blob, "foto.webp");
      }
    }
  }
  return uploadProductPhoto(previous, data);
}

const initialState: ProductPhotoUploadState = {};

type ProductPhotoUploaderProps = {
  productId: string;
  productName: string;
  category: string;
  photoUploadEnabled: boolean;
  photoUrl?: string | null;
};

export function ProductPhotoUploader(props: ProductPhotoUploaderProps & {
  photoTwo?: string | null;
  photoThree?: string | null;
}) {
  return <>
    <PhotoSlot key={props.productId} {...props} slot="main" />
    {props.photoUploadEnabled && <details className="mt-3">
      <summary className="cursor-pointer py-3 font-bold text-primary">Galería · agregar o cambiar dos fotos más</summary>
      <PhotoSlot key={props.productId + "-2"} {...props} slot="photoTwo" photoUrl={props.photoTwo} />
      <PhotoSlot key={props.productId + "-3"} {...props} slot="photoThree" photoUrl={props.photoThree} />
    </details>}
  </>;
}

export function PhotoSlot({
  slot,
  productId,
  productName,
  category,
  photoUploadEnabled,
  photoUrl,
}: ProductPhotoUploaderProps & { slot: string }) {
  const title = slot === "avatar" ? "Foto de perfil" : slot === "main" ? "Foto del producto · portada" : slot === "photoTwo" ? "Foto 2" : "Foto 3";
  const [state, action, pending] = useActionState(uploadOptimized, initialState);

  return (
    <section
      aria-label={`${slot === "main" ? "Foto opcional" : title} de ${productName}`}
      className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">
          {title} <span className="font-normal text-slate-500">(opcional)</span>
        </p>
        <p className="text-xs text-slate-600">JPG, PNG o WebP · máximo 5 MB</p>
      </div>
      <p className="mt-1 text-xs text-slate-600">
        {slot !== "avatar" && "Puedes vender sin foto. "}La foto será pública. Al subir otra en este espacio, reemplazas la anterior.
      </p>
      {(state.photoUrl || photoUrl) && (
        <div className="mt-3">
          <ProductPhoto
            category={category}
            photoUrl={state.photoUrl ?? photoUrl}
            productName={productName}
            size={slot === "main" ? "detail" : "card"}
          />
        </div>
      )}
      {photoUploadEnabled ? (
        <form action={action} className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <input type="hidden" name="slot" value={slot} />
          <input name="productId" type="hidden" value={productId} />
          <div className="min-w-0 flex-1">
            <label className="block text-xs font-medium text-slate-700" htmlFor={slot}>
              {photoUrl || state.photoUrl ? "Cambiar foto" : "Agregar foto"}
            </label>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-emerald-50 file:px-2 file:py-1 file:font-semibold file:text-emerald-900"
              id={slot}
              name="photo"
              required
              type="file"
            />
          </div>
          <button
            className="min-h-11 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Subiendo..." : "Subir foto"}
          </button>
          {slot === "avatar" && (state.photoUrl || photoUrl) && (
            <button className="min-h-11 rounded-lg border border-border px-3 font-semibold text-red-800"
              disabled={pending} name="removeAvatar" value="yes" formNoValidate type="submit">
              Quitar foto del perfil
            </button>
          )}
        </form>
      ) : (
        <p className="mt-2 text-xs text-slate-600">
          Publica la oferta para agregar una foto; también puedes dejarla sin foto.
        </p>
      )}
      {state.message && (
        <p
          className={`mt-2 text-sm ${state.ok ? "text-emerald-900" : "text-red-800"}`}
          role={state.ok ? "status" : "alert"}
        >
          {state.message}
        </p>
      )}
    </section>
  );
}
