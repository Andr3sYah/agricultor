import type { SellerPublicContactProfile } from "./seller-contact";
import { getSellerPublicContact } from "./seller-contact";

export function SellerPublicContact({
  profile,
  product,
  negotiating = false,
  showLocation = true,
}: {
  profile: SellerPublicContactProfile;
  product?: { id: string; name: string };
  negotiating?: boolean;
  showLocation?: boolean;
}) {
  const contact = getSellerPublicContact(profile);
  if (!contact) return null;

  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const base = process.env.APP_URL?.trim() || (host ? `https://${host}` : "https://agricultor-blond.vercel.app");
  const text = product
    ? `Encontré tu producto en ${new URL("/catalogo/" + encodeURIComponent(product.id), base)}. Me interesa ${product.name}. ¿Sigue disponible?`
    : `Encontré tu perfil en ${base}. ¿Qué productos tienes disponibles?`;

  return (
    <section aria-label="Contacto y ubicación del vendedor" className="mt-4 rounded-2xl border border-border bg-background/70 p-4">
      <p className="font-semibold">Contacto del vendedor</p>
      {showLocation && <p className="mt-1 text-sm wrap-anywhere text-foreground/75">
        {contact.exactLocation
          ? <>Ubicación exacta: {contact.exactLocation}, {contact.municipality}{contact.department ? `, ${contact.department}` : ""}</>
          : <>Ubicación aproximada: {contact.neighborhood ? `${contact.neighborhood}, ` : ""}{contact.municipality}{contact.department ? `, ${contact.department}` : ""}</>}
      </p>}
      {negotiating && (
        <p className="mt-2 text-sm text-foreground/75">
          Contacta al vendedor para acordar el precio. La negociación y el pago se hacen fuera de Agricultor.
        </p>
      )}
      {contact.whatsappUrl && (
        <a
          aria-label="Contactar al vendedor por WhatsApp"
          className="mt-2 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-white underline-offset-2 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          href={`${contact.whatsappUrl}?${new URLSearchParams({ text })}`}
          rel="noreferrer"
          target="_blank"
        >
          Escribir por WhatsApp
        </a>
      )}
      <a aria-label="Llamar al vendedor" className="mt-2 block min-h-11 break-all font-semibold text-primary underline underline-offset-2" href={`tel:+${contact.phone}`}>
        Teléfono de contacto: +57 {contact.phone.slice(2)}
      </a>
      <a aria-label="Enviar correo al vendedor" className="block min-h-11 break-all font-semibold text-primary underline underline-offset-2" href={`mailto:${contact.email}`}>
        Correo: {contact.email}
      </a>
    </section>
  );
}
