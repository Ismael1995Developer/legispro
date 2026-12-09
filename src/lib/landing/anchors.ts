/** Id da seção num `href` interno (`#planos`), ou `null` para qualquer outro link. */
export function sectionIdFromHref(
  href: string | null | undefined,
): string | null {
  if (!href?.startsWith("#")) return null;
  const id = href.slice(1);
  return /^[A-Za-z][\w-]{0,63}$/.test(id) ? id : null;
}

/** O mesmo endereço, sem o fragmento. Query (UTM, fbclid) fica intacta. */
export function urlWithoutHash(href: string): string {
  const at = href.indexOf("#");
  return at === -1 ? href : href.slice(0, at);
}
