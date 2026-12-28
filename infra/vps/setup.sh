#!/usr/bin/env bash
# Installation du VPS OVHcloud VPS-1 (Ubuntu 24.04), relançable.
#   sudo bash setup.sh internal   # pendant l'essai, avant le DNS (certificat local)
#   sudo bash setup.sh acme       # le jour de la bascule DNS (Let's Encrypt)
# À lancer par `sudo` depuis le compte d'administration (« ubuntu » sur
# l'image d'OVHcloud), pas depuis une session root : c'est ce qui permet de
# fermer la connexion SSH de root sans s'enfermer dehors.
# Lancé depuis une copie de infra/vps/ (Caddyfile.*, robot-gate.sh).
# Ne contient ni ne lit aucun secret : la clé du robot est générée ici et
# Nareg la verse lui-même dans les secrets GitHub (voir README.md).
set -euo pipefail
cd "$(dirname "$0")"
MODE="${1:?usage : setup.sh internal|acme}"
[ "$MODE" = internal ] || [ "$MODE" = acme ] || { echo "mode inconnu : $MODE" >&2; exit 2; }
[ "$(id -u)" = 0 ] || { echo "à lancer en root" >&2; exit 1; }

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq unattended-upgrades ufw rsync curl debian-keyring debian-archive-keyring apt-transport-https gnupg lynis

# Mises à jour de sécurité automatiques, redémarrage la nuit si le noyau l'exige.
cat > /etc/apt/apt.conf.d/52robot-upgrades <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:10";
EOF
dpkg-reconfigure -f noninteractive unattended-upgrades

# Caddy, dépôt officiel.
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -yq caddy
fi

# Caddy ne lit que ce qu'il sert : ni /root, ni /home, ni les clés SSH.
mkdir -p /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/confinement.conf <<'EOF'
[Service]
ProtectHome=yes
ProtectSystem=strict
ReadWritePaths=/var/lib/caddy -/var/log/caddy
InaccessiblePaths=/etc/ssh /root
NoNewPrivileges=yes
EOF
systemctl daemon-reload
# Journaux d'accès (Caddyfile généré : /var/log/caddy/access-<vitrine>.log).
install -d -o caddy -g caddy -m 0750 /var/log/caddy

# Pare-feu : SSH et web, rien d'autre.
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# SSH par clé seulement, et plus de root dès qu'un compte d'administration
# avec sa clé existe (celui qui a lancé sudo). sshd garde la PREMIÈRE valeur
# lue : le fichier s'appelle 00-… pour passer avant 50-cloud-init.conf, qui
# peut rouvrir les mots de passe sur une image d'hébergeur. La configuration
# est testée avant le rechargement, puis relue telle que sshd l'applique.
ADMIN="${SUDO_USER:-}"
ROOT_LOGIN=prohibit-password
if [ -n "$ADMIN" ] && [ "$ADMIN" != root ]; then
  ADMIN_HOME="$(getent passwd "$ADMIN" | cut -d: -f6)"
  if [ -s "$ADMIN_HOME/.ssh/authorized_keys" ]; then ROOT_LOGIN=no; fi
fi
rm -f /etc/ssh/sshd_config.d/50-robot.conf
cat > /etc/ssh/sshd_config.d/00-armenie-info.conf <<EOF
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin $ROOT_LOGIN
MaxAuthTries 3
X11Forwarding no
EOF
sshd -t
systemctl reload ssh
sshd -T | grep -qx 'passwordauthentication no' || { echo "✗ sshd accepte encore les mots de passe" >&2; exit 1; }
[ "$ROOT_LOGIN" = no ] || echo "⚠ root peut encore se connecter par clé : relancer par sudo depuis le compte d'administration" >&2

# CrowdSec : bannit les adresses qui essaient des mots de passe sur SSH. Sans
# son « bouncer » pare-feu il détecte sans rien bannir. Il ne lit PAS les
# journaux de Caddy, et ne doit pas les lire : derrière Cloudflare les paquets
# web viennent de Cloudflare, bannir une de ses adresses couperait tous les
# lecteurs. Le web se défend dans Cloudflare.
if ! command -v cscli >/dev/null; then
  curl -s https://install.crowdsec.net | sh
  apt-get install -yq crowdsec
fi
apt-get install -yq crowdsec-firewall-bouncer-nftables
cscli collections install crowdsecurity/sshd >/dev/null
systemctl reload crowdsec
systemctl is-active --quiet crowdsec-firewall-bouncer || { echo "✗ le bouncer CrowdSec ne tourne pas : rien ne serait banni" >&2; exit 1; }

# L'utilisateur du robot : sa seule clé est bornée à robot-gate.
id robot >/dev/null 2>&1 || useradd --create-home --shell /bin/bash robot
install -m 0755 robot-gate.sh /usr/local/bin/robot-gate
mkdir -p /srv/site/ch/releases /srv/site/org/releases
chown -R robot:robot /srv/site
chmod 0755 /srv /srv/site /srv/site/ch /srv/site/org
# La clé n'est créée qu'une fois : relancer ce script (après le shred de la
# clé privée, README étape 3) ne doit pas remplacer celle que GitHub détient.
install -d -m 0700 -o robot -g robot /home/robot/.ssh
if [ ! -s /home/robot/.ssh/authorized_keys ]; then
  ssh-keygen -q -t ed25519 -N '' -C robot@armenie-info -f /root/robot-key
  printf 'command="/usr/local/bin/robot-gate",restrict %s\n' "$(cat /root/robot-key.pub)" > /home/robot/.ssh/authorized_keys
  chown robot:robot /home/robot/.ssh/authorized_keys
  chmod 0600 /home/robot/.ssh/authorized_keys
fi

# Caddyfile généré (npm run caddy:gen), validé avant tout rechargement : une
# erreur de syntaxe ne coupe jamais le site déjà servi.
install -m 0644 "Caddyfile.$MODE" /etc/caddy/Caddyfile.new
caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile.new
mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
# restart, pas reload : le confinement (drop-in) ne s'applique qu'au
# démarrage du service — un reload laisserait Caddy sans lui jusqu'au
# prochain redémarrage de la machine, où une erreur couperait le site.
systemctl enable caddy
systemctl restart caddy
systemctl is-active --quiet caddy || { journalctl -u caddy -n 30 --no-pager; exit 1; }

echo "✓ VPS prêt (mode $MODE). Étapes suivantes : infra/vps/README.md"
