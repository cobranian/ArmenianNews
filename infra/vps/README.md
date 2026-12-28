# VPS Infomaniak — le serveur du site

VPS Lite 2 vCPU / 2 Go / 40 Go, Ubuntu 24.04, en Suisse. Il ne fait que
**servir** les deux vitrines : aucun secret, aucun robot. Le site lui arrive
du runner de la maison par `scripts/deploy-vps.mjs` (étape « Déployer sur le
VPS » de `hourly.yml`, quand `DEPLOY_TARGET` vaut `both` ou `vps`).

Conception : dépôt privé `armenie-info-securite`, dossier `hebergement/` (voir `docs/hebergement.md`).

## Ce qu'il y a dessus

| Chemin | Rôle |
|---|---|
| `/srv/site/<ch\|org>/releases/<AAAAMMJJ-HHMMSS>/` | une version complète du site, 3 gardées |
| `/srv/site/<ch\|org>/current` | lien vers la version servie, basculé d'un coup |
| `/etc/caddy/Caddyfile` | copie de `Caddyfile.internal` ou `.acme`, **générés** depuis `firebase.json` (`npm run caddy:gen`) |
| `/usr/local/bin/robot-gate` | la seule commande que la clé du robot peut lancer |

## Installation (une fois)

1. Commander le VPS chez Infomaniak, avec ta clé SSH publique. Noter son IP.
2. Depuis ce dossier sur ton PC :
   ```bash
   scp -r infra/vps root@<IP>:/root/vps
   ssh root@<IP> 'bash /root/vps/setup.sh internal'
   ```
3. Verser les trois secrets du robot **sans jamais les afficher** :
   ```bash
   gh secret set VPS_HOST --body <IP>
   ssh root@<IP> cat /root/robot-key | gh secret set VPS_SSH_KEY
   ssh-keyscan -t ed25519 <IP> | gh secret set VPS_KNOWN_HOSTS
   ssh root@<IP> 'shred -u /root/robot-key'   # la clé privée n'a plus rien à faire sur le VPS
   ```
   Contrôle des redirections ouvertes (aucune ne doit envoyer ailleurs que sur le site) :
   ```bash
   for p in '//evil.com/../radio' '/%5Cevil.com/../radio' '/\\evil.com/radio'; do
     curl -sk -o /dev/null -w "%{http_code} %{redirect_url}\n" --path-as-is --resolve armenieinfo.ch:443:<IP> "https://armenieinfo.ch$p"
   done
   ```
4. Le jour de la bascule DNS : `ssh root@<IP> 'bash /root/vps/setup.sh acme'`,
   enregistrements en **nuage gris** à ce moment-là, orange ensuite
   (guide Cloudflare du dépôt privé, phase B, et « Ce que le proxy change sur
   le VPS » pour ce qui reste à écrire dans `caddy:gen` et `setup.sh`).

## Mettre à jour la configuration

Une règle change dans `firebase.json` (en-tête, redirection) → `npm run
caddy:gen`, commit, puis recopier `infra/vps/` et relancer `setup.sh` avec le
mode en cours. `caddy validate` passe **avant** le rechargement : une erreur
laisse l'ancienne configuration en service.

## Revenir à la version précédente du site

```bash
ssh root@<IP> 'ls /srv/site/ch/releases'           # les 3 versions
ssh root@<IP> 'sudo -u robot env SSH_ORIGINAL_COMMAND="activate ch <version>" /usr/local/bin/robot-gate'
```
