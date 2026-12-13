"use client";

import { startTransition, useActionState, useState } from "react";
import type { SellerProfile } from "@/generated/prisma/client";
import {
  COLOMBIA_DEPARTMENTS,
  inferColombianLocation,
  selectColombianDepartment,
} from "./colombian-location";
import { saveSellerProfile } from "./seller-profile-action";

const fieldClass = "mt-1 block min-h-11 min-w-0 w-full bg-white rounded-lg border border-slate-300 px-3 py-2";

function ColombiaLocationFields({
  profile,
}: {
  profile: SellerProfile | null;
}) {
  const savedLocation = inferColombianLocation(
    profile?.municipality,
    profile?.department,
  );
  const [department, setDepartment] = useState(savedLocation?.department ?? "");
  const [municipality, setMunicipality] = useState(savedLocation?.municipality ?? "");
  const municipalities =
    COLOMBIA_DEPARTMENTS.find((option) => option.name === department)?.municipalities ?? [];

  return (
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
      <legend className="mb-2 font-semibold">Ubicación aproximada (obligatoria)</legend>
      <div>
        <label className="block font-medium" htmlFor="department">Departamento</label>
        <select
          className={fieldClass}
          id="department"
          name="department"
          onChange={(event) => {
            const selection = selectColombianDepartment(event.target.value);
            setDepartment(selection.department);
            setMunicipality(selection.municipality);
          }}
          required
          value={department}
        >
          <option value="">Elige un departamento</option>
          {COLOMBIA_DEPARTMENTS.map((option) => (
            <option key={option.name} value={option.name}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block font-medium" htmlFor="municipality">Municipio</label>
        <select
          className={fieldClass}
          disabled={!department}
          id="municipality"
          name="municipality"
          onChange={(event) => setMunicipality(event.target.value)}
          required
          value={municipality}
        >
          <option value="">
            {department ? "Elige un municipio" : "Elige primero un departamento"}
          </option>
          {municipalities.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
      {profile?.municipality && !savedLocation && (
        <p className="text-sm text-slate-600">
          Conservamos tu ubicación anterior ({profile.municipality}). Elige su departamento y municipio para actualizarla.
        </p>
      )}
    </fieldset>
  );
}

export function SellerProfileForm({
  profile,
  returnTo = "",
}: {
  profile: SellerProfile | null;
  returnTo?: string;
}) {
  const [state, action, pending] = useActionState(saveSellerProfile, { message: "" });

  const [share, setShare] = useState(Boolean(profile?.publicContactConsentAt && profile.phonePublic && profile.emailPublic));
  const panel = "min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-6";

  return (
    <form
      action={action}
      className="min-w-0 space-y-5"
      onSubmit={event => {
        // Conservar los campos y permisos elegidos cuando el servidor rechaza un dato.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {returnTo && <input name="returnTo" type="hidden" value={returnTo} />}
      {returnTo && (
        <p className="rounded-xl bg-surface-accent p-4">
          Completa tu ubicación y autoriza tus datos de contacto una sola vez.
          Los usaremos en tus próximas ofertas. Puedes dejar la presentación en blanco.
        </p>
      )}
      <section className={panel}>
        <h2 className="text-2xl font-bold">Así te conocerán</h2>
        <label className="block font-medium">Nombre del vendedor o negocio (opcional)
          <input className={fieldClass} name="name" minLength={2} maxLength={80}
            defaultValue={profile?.name === "Productor local" ? "" : profile?.name ?? ""}
            placeholder="Ej. Finca La Esperanza" />
        </label>
        <p className="text-sm">Si lo dejas vacío, aparecerás como «Productor local». Tu nombre de cuenta se mantiene privado.</p>
        <label className="block font-medium">Frase de presentación (opcional)
          <input className={fieldClass} name="title" aria-describedby="title-help" maxLength={80} defaultValue={profile?.title ?? ""} placeholder="Productores de papa del altiplano" />
        </label>
        <p id="title-help" className="text-sm">Aparece debajo del nombre de tu tienda en el perfil público. Se guarda una sola vez y puedes cambiarla cuando quieras.</p>
        <label className="block font-medium">Descripción (opcional)
          <textarea className={fieldClass} defaultValue={profile?.description ?? ""} name="description"
            maxLength={600} rows={4} placeholder="Cuéntales qué cultivas, cómo cosechas o dónde entregas." />
        </label>
      </section>
      <section className={panel}>
        <h2 className="text-2xl font-bold">Dónde cultivas</h2>
        <p>El municipio y el departamento siempre aparecen en tu perfil público y tus ofertas.</p>
        <ColombiaLocationFields profile={profile} />
        <label className="block font-medium">Barrio o vereda (opcional y público)
          <input className={fieldClass} defaultValue={profile?.neighborhood ?? ""} maxLength={100} name="neighborhood" placeholder="Ej. El Porvenir" />
        </label>
        <label className="block font-medium">Ubicación exacta (opcional)
          <input className={fieldClass} autoComplete="off" defaultValue={profile?.exactLocation ?? ""} maxLength={240} name="exactLocation" />
        </label>
        <label className="flex min-h-11 items-start gap-3">
          <input className="mt-1 size-5 shrink-0" defaultChecked={Boolean(profile?.exactLocationPublic && profile.exactLocationConsentAt)} name="publishExactLocation" type="checkbox" />
          Acepto publicar mi ubicación exacta en el perfil y las ofertas.
        </label>
      </section>
      <section className={panel}>
        <h2 className="text-2xl font-bold">Contacto y visibilidad</h2>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input className="size-5 shrink-0" defaultChecked={profile?.published} name="published" type="checkbox" />
          Mostrar mi perfil en el catálogo
        </label>
        <p className="text-sm">Puedes compartir tu perfil sin datos de contacto. Para vender necesitas publicar tu teléfono y correo. Si retiras este permiso, se ocultarán tus ofertas.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="min-w-0 font-medium">Teléfono de contacto
            <input className={fieldClass} autoComplete="tel-national" defaultValue={profile?.phone?.replace(/^57(?=3[0-9]{9}$)/, "") ?? ""}
              inputMode="tel" maxLength={24} name="phone" placeholder="Celular de 10 dígitos" required={share || Boolean(returnTo)} type="tel" />
          </label>
          <label className="min-w-0 font-medium">Correo de contacto
            <input className={fieldClass} defaultValue={profile?.email ?? ""} maxLength={254} name="email" required={share || Boolean(returnTo)} type="email" />
          </label>
        </div>
        <label className="flex min-h-11 items-start gap-3">
          <input className="mt-1 size-5 shrink-0" checked={share} onChange={event => setShare(event.target.checked)}
            name="publishContacts" required={Boolean(returnTo)} type="checkbox" />
          Acepto publicar mi teléfono y correo para recibir consultas de compradores.
        </label>
      </section>
      <div className="sticky bottom-0 rounded-2xl border border-border bg-surface p-3 shadow-md">
        {state.message && <p className="mb-2 text-sm font-medium" role={state.ok ? "status" : "alert"}>{state.message}</p>}
        <button className="min-h-12 w-full rounded-xl bg-primary px-4 font-bold text-white disabled:opacity-60" disabled={pending} type="submit">
          {pending ? "Guardando..." : returnTo ? "Guardar y continuar" : "Guardar perfil"}
        </button>
      </div>
    </form>
  );
}
