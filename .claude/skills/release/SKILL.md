---
name: release
description: Préparer une version publiée de CardManager (numéro, notes de version, PR vers dev, suivi du workflow Release). À utiliser quand Félix demande de publier, sortir ou préparer une version (« fais une v1.2.0 », « publie », « release »).
---

# Publier une version

La publication est faite par le workflow `.github/workflows/release.yml` quand une PR qui modifie `.github/release-notes.md` est fusionnée dans `dev` (version lue dans `src-tauri/tauri.conf.json` ; rien si le tag existe déjà). Cf. `docs/architecture.md` « Versions publiées ».

## 1. Choisir le numéro
- `MAJEUR.MINEUR.CORRECTIF` : correctif seul → `x.y.Z+1` ; fonction nouvelle → `x.Y+1.0` ; rupture (format de données, ancienne version qui ne peut plus synchroniser) → à décider avec Félix.
- Une migration `user/` rend la synchro impossible avec les appareils restés sur l'ancienne version : le dire dans les notes (« Update all your devices »).
- Pré-version : `x.y.z-beta.N`, publiée par l'onglet Actions (« Run workflow », tag), jamais par les notes.

## 2. Écrire les notes (`.github/release-notes.md`)
- Remplacer tout le fichier par les notes de la nouvelle version (l'ancienne reste dans sa release GitHub).
- **Anglais**, sans titre, sections `### Added`, `### Changed`, `### Fixed`, seulement celles qui s'appliquent, dans cet ordre.
- Une ligne par changement, sans point final, du point de vue de l'utilisateur : Added « Card scanning in Japanese » ; Changed « X now does Y » ; Fixed = le défaut (« Japanese Pokémon cards not recognized by the scanner »). Aucun détail technique, aucun nom de modèle.
- Partir de `git log --oneline <dernier tag>..origin/dev` et des PR fusionnées ; ne lister que ce qui se voit dans l'appli.
- Le même texte s'affiche dans l'appli (fenêtre « What's new », Réglages → About) : vérifier son rendu (`ChangelogView`, `about.test.ts`).

## 3. Monter la version
- `src-tauri/tauri.conf.json` → `version` (seul endroit ; le versionCode Android en est dérivé).

## 4. PR et publication
- Branche `claude/*`, un commit `chore(release): vX.Y.Z`, PR en brouillon vers `dev` avec les notes dans le corps.
- Contrôles : `typecheck`, `knip`, `test:unit` (le journal est lu par l'appli), CI verte.
- Félix fusionne (ou dit « fusionne »). Suivre ensuite le run *Release* : `gh api "repos/Vagharlix/CardManager/actions/runs?branch=dev&event=push&per_page=5"`.
- Vérifier la release : `gh api repos/Vagharlix/CardManager/releases/tags/vX.Y.Z --jq '.assets[].name'` → 8 fichiers (exécutable Linux, .deb, .rpm, .AppImage, .exe, .msi hors pré-version, .dmg, .apk) et le corps = notes + « --- » + `.github/release-install.md`.

## Échecs connus
- Publication sans les secrets de signature Android → le job échoue exprès (jamais d'APK qui ne mettrait pas à jour l'appli installée).
- « account locked due to billing issue » → Settings → Billing → Budgets (à faire par Félix).
- WiX refuse « -beta » : pas de `.msi` pour une pré-version.
