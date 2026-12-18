import type { ComponentChildren, JSX } from "preact";

type AnchorProps = JSX.IntrinsicElements["a"];

interface LinkProps extends AnchorProps {
  href: string;
  children?: ComponentChildren;
}

/**
 * Tautan internal.
 *
 * Navigasi SPA ditangani listener global `preact-router`, jadi cukup merender
 * `<a href>`. Komponen ini hanya menyempitkan tipe `href` menjadi wajib.
 */
export function Link({ href, children, ...rest }: LinkProps) {
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}
