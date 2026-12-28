# VPS OVHcloud — le serveur du site

VPS-1 (2 vCPU / 4 Go / 40 Go), Ubuntu 24.04. Il ne fait que **servir** les
deux vitrines : aucun secret, aucun robot. Le site lui arrive du runner de la
maison par `scripts/deploy-vps.mjs` (étape « Déployer sur le VPS » de
`hourly.yml`, quand `DEPLOY_TARGET` vaut `both` ou `vps`).

Conception : dépôt privé `armenie-info-securite`, dossier `hebergement/` (voir `docs/hebergement.md`).

## Ce qu'il y a dessus

| Chemin | Rôle |
|---|---|
| `/srv/site/<ch\|org>/releases/<AAAAMMJJ-HHMMSS>/` | une version complète du site, 3 gardées |
| `/srv/site/<ch\|org>/current` | lien vers la version servie, basculé d'un coup |
| `/etc/caddy/Caddyfile` | copie de `Caddyfile.internal` ou `.acme`, **générés** depuis `firebase.json` (`npm run caddy:gen`) |
| `/var/log/caddy/access-<ch\|org>.log` | journal d'accès : adresse du lecteur, Referer ; 14 jours au plus |
| `/usr/local/bin/robot-gate` | la seule commande que la clé du robot peut lancer |
| CrowdSec et son bouncer pare-feu | bannit les adresses qui forcent SSH ; ne lit pas les journaux web |

## Installation (une fois)

1. Commander le VPS chez OVHcloud, avec ta clé SSH publique. Noter son IP.
   L'image d'OVHcloud crée le compte `ubuntu` (sudo, ta clé) ; root n'a pas
   de connexion directe.
2. Depuis la racine du dépôt sur ton PC :
   ```bash
   scp -r infra/vps ubuntu@<IP>:vps
   ssh ubuntu@<IP> 'sudo bash vps/setup.sh internal'
   ```
   Le script s'arrête de lui-même si sshd accepte encore un mot de passe ou
   si le bouncer CrowdSec ne tourne pas.
3. Verser les trois secrets du robot **sans jamais les afficher** :
   ```bash
   gh secret set VPS_HOST --body <IP>
   ssh ubuntu@<IP> sudo cat /root/robot-key | gh secret set VPS_SSH_KEY
   ssh-keyscan -t ed25519 <IP> | gh secret set VPS_KNOWN_HOSTS
   ssh ubuntu@<IP> 'sudo shred -u /root/robot-key'   # la clé privée n'a plus rien à faire sur le VPS
   ```
   `VPS_HOST` reste une **adresse IP** : aucun nom en nuage gris ne doit
   pointer sur le VPS, il révélerait l'origine derrière Cloudflare.
4. Contrôles, avant tout trafic réel :
   ```bash
   # redirections ouvertes : aucune ne doit envoyer ailleurs que sur le site
   for p in '//evil.com/../radio' '/%5Cevil.com/../radio' '/\\evil.com/radio'; do
     curl -sk -o /dev/null -w "%{http_code} %{redirect_url}\n" --path-as-is --resolve armenieinfo.ch:443:<IP> "https://armenieinfo.ch$p"
   done
   # parité avec Firebase, vitrine par vitrine (aucun écart attendu)
   node scripts/parity.mjs --site ch --vps <IP> --insecure
   node scripts/parity.mjs --site org --vps <IP> --insecure
   # note de durcissement
   ssh ubuntu@<IP> 'sudo lynis audit system --quick' | tail -40
   ```
5. Le jour de la bascule DNS : `ssh ubuntu@<IP> 'sudo bash vps/setup.sh acme'`,
   enregistrements en **nuage gris** à ce moment-là, orange ensuite (guide
   Cloudflare du dépôt privé, phase B).
6. Deux semaines après le nuage orange, sans incident : fermer l'origine.
   ```bash
   ssh ubuntu@<IP> 'sudo bash vps/origine-fermee.sh fermer'
   ```
   Même règle dans le pare-feu d'OVHcloud (espace client), plus
   « Authenticated Origin Pulls » dans Cloudflare. Avant tout retour au nuage
   gris : `origine-fermee.sh ouvrir`, sinon le site ne répond plus.

## Derrière Cloudflare

Le Caddyfile généré lit l'adresse du lecteur dans `CF-Connecting-IP`, et
seulement quand la connexion vient d'une plage Cloudflare
(`CLOUDFLARE_RANGES`, `scripts/lib/caddy-config.mjs`). Ces plages changent
rarement, mais elles changent :

```bash
npm run caddy:gen -- --check    # compare à la liste publiée par Cloudflare
```

Un écart : mettre `CLOUDFLARE_RANGES` à jour, `npm run caddy:gen`, puis la
procédure ci-dessous — et relancer `origine-fermee.sh fermer` si l'origine
est fermée. Une plage manquante, origine fermée, ce sont des lecteurs en 521.

## Mettre à jour la configuration

Une règle change dans `firebase.json` (en-tête, redirection) → `npm run
caddy:gen`, commit, puis recopier `infra/vps/` et relancer `setup.sh` avec le
mode en cours. `caddy validate` passe **avant** le rechargement : une erreur
laisse l'ancienne configuration en service.

## Revenir à la version précédente du site

```bash
ssh ubuntu@<IP> 'ls /srv/site/ch/releases'           # les 3 versions
ssh ubuntu@<IP> 'sudo -u robot env SSH_ORIGINAL_COMMAND="activate ch <version>" /usr/local/bin/robot-gate'
```
