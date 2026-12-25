#!/usr/bin/env bash
# Commande forcée de la clé du robot sur le VPS (authorized_keys de `robot` :
# command="/usr/local/bin/robot-gate",restrict ssh-ed25519 …).
#
# La clé vit dans les secrets GitHub et sur le runner de la maison : si l'un
# des deux est compromis, elle ne permet QUE ces quatre commandes, chacune
# confinée à /srv/site/<ch|org>/ :
#   rsync --server … <site>/releases/<AAAAMMJJ-HHMMSS>/   envoyer une version (via rrsync)
#   seal <site> <version>       marquer un envoi complet (juste après rsync)
#   activate <site> <version>   la servir (refusé si non scellée, ou sans index.html / 404.html)
#   list <site>                 « current <version> » puis « <version> sealed|partial »
#   remove <site> <version>     effacer une version (jamais celle servie)
# Le choix de ce qu'on efface est fait par scripts/lib/releases.mjs, testé.
# ROBOT_GATE_PARSE=1 : valide et affiche la commande sans rien exécuter
# (test/releases.test.mjs).
set -euo pipefail

BASE=/srv/site
# Racine de remplacement pour les tests seulement : sshd pose toujours
# SSH_CONNECTION, que le client ne peut pas vider — par SSH, jamais pris.
if [ -z "${SSH_CONNECTION:-}" ] && [ -n "${ROBOT_GATE_BASE:-}" ]; then BASE=$ROBOT_GATE_BASE; fi
REL='^[0-9]{8}-[0-9]{6}$'
SITE='^(ch|org)$'
cmd="${SSH_ORIGINAL_COMMAND:-}"

deny() { echo "robot-gate : refusé : $cmd" >&2; exit 1; }

# Aucun métacaractère de shell, jamais : la commande n'est pas réinterprétée,
# mais on ne laisse même pas l'occasion d'essayer.
case "$cmd" in *[\;\&\|\`\$\<\>\(\)\{\}\\\"\'\*\?]*) deny ;; esac
# Une seule ligne : rrsync relit SSH_ORIGINAL_COMMAND en entier, un saut de
# ligne ferait passer des arguments que cette porte n'a pas vus.
case "$cmd" in *$'\n'*|*$'\r'*) deny ;; esac
read -r -a w <<< "$cmd"
[ "${#w[@]}" -gt 0 ] || deny

rel=""
case "${w[0]}" in
  list)
    [ "${#w[@]}" -eq 2 ] && [[ ${w[1]} =~ $SITE ]] || deny
    kind=list; site=${w[1]} ;;
  activate|remove|seal)
    [ "${#w[@]}" -eq 3 ] && [[ ${w[1]} =~ $SITE ]] && [[ ${w[2]} =~ $REL ]] || deny
    kind=${w[0]}; site=${w[1]}; rel=${w[2]} ;;
  rsync)
    [ "${#w[@]}" -ge 4 ] && [ "${w[1]}" = "--server" ] || deny
    last=${w[${#w[@]}-1]}
    [[ $last =~ ^(ch|org)/releases/([0-9]{8}-[0-9]{6})/$ ]] || deny
    site=${BASH_REMATCH[1]}; rel=${BASH_REMATCH[2]}
    for x in "${w[@]:2:${#w[@]}-3}"; do
      case "$x" in
        .|--delete|"--link-dest=/$site/current/"|-[a-zA-Z.]*) ;;
        *) deny ;;
      esac
    done
    kind=rsync ;;
  *) deny ;;
esac

# rsync n'écrit que dans une version NEUVE : réécrire une version scellée,
# ou celle en ligne, contournerait les contrôles d'activate.
if [ "$kind" = rsync ] && [ -e "$BASE/$site/releases/$rel" ]; then
  echo "robot-gate : la version $rel existe déjà" >&2; exit 1
fi

if [ "${ROBOT_GATE_PARSE:-}" = "1" ]; then
  echo "$kind $site${rel:+ $rel}"
  exit 0
fi

dir="$BASE/$site"
current=$(readlink "$dir/current" 2>/dev/null | sed 's#^releases/##' || true)

case "$kind" in
  rsync)
    # Les options du client ne sont jamais passées telles quelles à rsync :
    # rrsync (livré avec rsync) les refiltre, confine tout chemin sous $BASE
    # (un --link-dest absolu y est réécrit), n'accepte que l'écriture (-wo),
    # et -munge neutralise les liens symboliques envoyés (un lien vers
    # /etc/shadow servi par Caddy). La garde ci-dessus n'est qu'une première
    # porte ; rrsync est la seconde.
    mkdir -p "$dir/releases"
    exec /usr/bin/rrsync -wo -munge "$BASE" ;;
  activate)
    d="$dir/releases/$rel"
    [ -f "$d/.sealed" ] || { echo "robot-gate : version non scellée (envoi inachevé) : $rel" >&2; exit 1; }
    [ -f "$d/index.html" ] && [ -f "$d/404.html" ] || { echo "robot-gate : version incomplète : $rel" >&2; exit 1; }
    # Aucun lien symbolique dans une version servie, même neutralisé.
    if [ -n "$(find "$d" -type l -print -quit)" ]; then echo "robot-gate : lien symbolique dans $rel" >&2; exit 1; fi
    ln -sfn "releases/$rel" "$dir/current.tmp"
    mv -Tf "$dir/current.tmp" "$dir/current" ;;
  seal)
    [ -d "$dir/releases/$rel" ] || deny
    touch "$dir/releases/$rel/.sealed" ;;
  list)
    echo "current $current"
    for r in $(ls -1 "$dir/releases" 2>/dev/null); do
      if [ -f "$dir/releases/$r/.sealed" ]; then echo "$r sealed"; else echo "$r partial"; fi
    done ;;
  remove)
    [ "$rel" != "$current" ] || deny
    rm -rf -- "$dir/releases/$rel" ;;
esac
