#!/usr/bin/env bash
# Installation du mini-PC de la maison (Ubuntu Server 24.04), en root, relançable.
#   sudo bash setup.sh
# Prépare la machine pour deux runners GitHub Actions (README.md, étape 4) :
# mises à jour automatiques, paquets que les images ubuntu-latest fournissent
# et que nos workflows supposent, utilisateur `runner` sans sudo, Tailscale.
# Aucun secret ici : ils restent chez GitHub et n'arrivent qu'à la durée d'un job.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "à lancer en root" >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive

apt-get update -q
apt-get upgrade -yq
apt-get install -yq unattended-upgrades git jq rsync curl wget unzip xz-utils \
  ffmpeg python3 python3-venv ca-certificates gnupg openssh-client \
  libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libdrm2 libxkbcommon0 \
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 \
  libpango-1.0-0 libcairo2 libxshmfence1 fonts-liberation fonts-noto-core

# Mises à jour de sécurité automatiques ; redémarrage à 04:10 UTC si besoin,
# loin du passage horaire de :23.
cat > /etc/apt/apt.conf.d/52robot-upgrades <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:10";
EOF
dpkg-reconfigure -f noninteractive unattended-upgrades
timedatectl set-timezone UTC

# gh, dépôt officiel (les workflows l'appellent : issues, PR, workflow run).
if ! command -v gh >/dev/null; then
  install -d -m 0755 /etc/apt/keyrings
  wget -qO /etc/apt/keyrings/githubcli-archive-keyring.gpg https://cli.github.com/packages/githubcli-archive-keyring.gpg
  chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list
  apt-get update -q
  apt-get install -yq gh
fi

# Tailscale : l'accès d'administration depuis le PC de Nareg, par une
# connexion SORTANTE (le mini-PC est sur le réseau invité, aucun port ouvert).
if ! command -v tailscale >/dev/null; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi

# L'utilisateur des runners : pas de sudo, pas de mot de passe.
id runner >/dev/null 2>&1 || useradd --create-home --shell /bin/bash runner
gpasswd -d runner sudo 2>/dev/null || true

echo "✓ mini-PC prêt. Étapes suivantes : infra/home/README.md (tailscale up, puis les runners)"
