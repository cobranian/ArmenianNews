# Mini-PC de la maison — le robot

Ryzen 7, 32 Go, 1 To, Ubuntu Server 24.04, sur le **réseau invité** de la box.
Il fait tourner **deux runners GitHub Actions** (étiquette `maison`) : les
workflows du robot y vont quand la variable de dépôt `ROBOT_RUNNER` vaut
`maison`. Les secrets restent chez GitHub.

Conception : dépôt privé `armenie-info-securite`, dossier `hebergement/` (voir `docs/hebergement.md`).

## Installation (une fois)

1. **Ubuntu Server 24.04** depuis une clé USB, utilisateur à toi, « OpenSSH
   server » coché.
2. **BIOS** : *Restore on AC Power Loss* / *Power On after AC loss* → **On**.
   Sans ce réglage, une coupure de courant arrête le robot jusqu'à ton retour.
3. Brancher le mini-PC sur le **réseau invité** de la box, puis :
   ```bash
   sudo bash infra/home/setup.sh
   sudo tailscale up          # ouvre un lien à valider dans ton navigateur
   ```
   Vérifier depuis ton PC (Tailscale installé) : `ssh <toi>@<nom-tailscale>`
   marche ; depuis le mini-PC, `ping <IP locale de ton PC>` **échoue**.
4. **Seulement une fois le dépôt privé** — deux runners :
   ```bash
   sudo -iu runner
   V=$(curl -s https://api.github.com/repos/actions/runner/releases/latest | jq -r .tag_name | sed 's/^v//')
   for n in 1 2; do
     mkdir -p ~/r$n && cd ~/r$n
     curl -sL -o r.tgz https://github.com/actions/runner/releases/download/v$V/actions-runner-linux-x64-$V.tar.gz
     tar xzf r.tgz && rm r.tgz
     ./config.sh --unattended --url https://github.com/cobranian/ArmenianNews \
       --token "$RUNNER_TOKEN" --name maison-$n --labels maison --replace
     cd ~
   done
   exit
   for n in 1 2; do (cd /home/runner/r$n && sudo ./svc.sh install runner && sudo ./svc.sh start); done
   ```
   `RUNNER_TOKEN` : *Settings → Actions → Runners → New self-hosted runner*,
   valable une heure. Le coller dans `export RUNNER_TOKEN=…` juste avant.
5. Basculer : `gh variable set ROBOT_RUNNER --body maison`, puis
   `gh variable set DEPLOY_TARGET --body both`.

## Retour arrière (une commande)

```bash
gh variable set ROBOT_RUNNER --body ubuntu-latest
gh variable set DEPLOY_TARGET --body firebase
```
