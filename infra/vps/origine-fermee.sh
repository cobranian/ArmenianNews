#!/usr/bin/env bash
# Ferme ou rouvre l'origine : 80 et 443 aux seules plages Cloudflare.
#   sudo bash origine-fermee.sh fermer   # deux semaines après le nuage orange
#   sudo bash origine-fermee.sh ouvrir   # secours : avant tout retour au nuage gris
# Lancé depuis une copie de infra/vps/ (cloudflare-ips.txt, généré par
# `npm run caddy:gen`). SSH (22) n'est jamais touché.
#
# Tant que l'origine est ouverte, qui connaît l'adresse du VPS contourne
# Cloudflare. Une fois fermée, un enregistrement repassé en nuage gris ne
# répond plus : `ouvrir` d'abord. Le pare-feu d'OVHcloud, en amont, se règle
# de la même façon dans l'espace client ; et la liste d'adresses ne prouve
# pas que la demande vient de NOTRE zone : « Authenticated Origin Pulls » la
# complète.
set -euo pipefail
cd "$(dirname "$0")"
ACTION="${1:?usage : origine-fermee.sh fermer|ouvrir}"
[ "$(id -u)" = 0 ] || { echo "à lancer en root" >&2; exit 1; }

case "$ACTION" in
  fermer)
    [ "$(grep -c . cloudflare-ips.txt)" -ge 20 ] || { echo "cloudflare-ips.txt incomplet" >&2; exit 1; }
    # Les plages d'abord, l'ouverture générale retirée ensuite : jamais un
    # instant sans règle.
    while read -r range; do
      [ -z "$range" ] || ufw allow proto tcp from "$range" to any port 80,443 comment cloudflare >/dev/null
    done < cloudflare-ips.txt
    ufw delete allow 80/tcp || true
    ufw delete allow 443/tcp || true
    ;;
  ouvrir)
    ufw allow 80/tcp
    ufw allow 443/tcp
    ;;
  *) echo "action inconnue : $ACTION" >&2; exit 2 ;;
esac
ufw status | grep -E '80|443' | head -40
echo "✓ origine : $ACTION"
