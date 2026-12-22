/** The deploy this page came from, such as `v24 · cb280d5`, or `dev` outside a deploy. */
export const siteVersion = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content ?? "";
