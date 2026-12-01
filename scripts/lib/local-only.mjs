// Un onglet de contrôle (prerender.mjs, hydration-check.mjs) ne parle qu'au
// serveur local : il attend le silence du réseau, donc la plus lente des images
// extérieures déciderait sinon du succès.
export async function localOnly(tab, origin) {
  await tab.setRequestInterception(true)
  tab.on('request', (r) => {
    const u = r.url()
    if (u.startsWith(origin + '/') || /^(data|blob):/.test(u)) r.continue()
    else r.abort()
  })
}
