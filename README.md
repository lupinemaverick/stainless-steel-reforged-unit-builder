# Stainless Steel: Reforged Unit Builder

A browser-based Medieval II: Total War unit designer for Stainless Steel: Reforged / Combat Reforged, based on the MUG Unit Builder.

[Hosted builder](https://stainless-steel-reforged-unit-builder.lupinemaverick.chatgpt.site/)

## Use

Open `index.html` in a modern browser, or serve this folder with `python -m http.server 8000`. The builder produces EDU blocks and CSV rows and imports/exports project JSON. Preset changes are stored in the current browser; project files are the portable way to move your work between the local and hosted versions.

## Build

Python 3 is required only to rebuild the standalone HTML:

```sh
python build.py
```

`src/base_v1.5.html` is the original MUG foundation. `src/` contains the Combat Reforged modules and branding stylesheet; `build.py` combines them into `index.html`. All inputs are included here and no machine-specific input paths are required.

## Current features

- Unit archetypes and selectable subtypes, including Command.
- Independent Equipment Grade; Royal Retinue requires Artisan.
- Category-filtered primary/secondary weapon presets, with a distinct None secondary category.
- Editable armor ensembles and weight-dependent layers.
- Offhand Shield/Defense Skill tradeoffs and corresponding legacy mass adjustments.
- Horse barding applied once to rider Armor.
- Live EDU/CSV output and portable project files.

Custom combat attributes retained as design metadata still require their corresponding engine runtime implementation; the builder does not implement those battle effects itself.

## Attribution

Derived from the MUG Unit Builder v1.5 and MUG Unit Creation Guide, with Stainless Steel: Reforged / Combat Reforged rules and presentation developed for King Siegfried. Original attribution remains in the source. No new distribution license has been assigned.

## Regression tests

The browser tests require Node.js and Playwright. After installing the pinned development dependency, install Chromium and run:

```sh
npm install
npx playwright install chromium
python build.py
npm test
```

To use an already installed compatible browser instead, set `SSR_BROWSER_EXECUTABLE` to its executable path. The suite covers Phase A Hook/Drag metadata, strict EDU exports, legacy/custom migration and rollback, plus existing quality, equipment, armor, barding, subtype and preset filtering behavior. No engine runtime is tested or implemented.

Phase A changes only untouched bill/greatsword attribute defaults. Hook/Drag remains a **Custom proposal — no engine runtime** with unspecified chance/lockout and no animation ID. See `docs/handoffs/Phase_A_Implementation_Report_2026-10-13.md` for verification and migration details.

Overall unit attributes are selected in grouped checkboxes above Extra attributes. The free-text field remains available for unlisted tags. Command stays in Unit Subtypes, sapping controls mirror each other, and attributes inherited from archetypes are shown as such. Forest hiding defaults to foot infantry but an explicit opt-out is saved. Desert Raider and Forest Ambusher each add +2 to the respective `stat_ground` value; their names are not emitted as unit attributes.

### Unit-building systems

The selector at the top keeps the three editing workflows independent. Combat
Reforged 0.1 is the existing preset builder and item editor. Combat Reforged 0.2
uses the Bible's infantry and cavalry tables for class-specific loadouts, unit
quality, and equipment grades. The builder resolves mount and projectile IDs from the RC2.0 base EDU reference.
When the exact projectile quality or class variant is absent, it offers the
closest existing ID in the same weapon family. For mounted units the EDU uses
rider mass and shows mount mass separately. Cost fields start with editable
RC2.0 class benchmarks, using Feudal Knights for heavy cavalry. Unit names,
dictionary keys, faction ownership and model IDs come from the unit designer.
Weapon effects that require unverified runtime support are outside the 0.2
calculation and export.

Stainless Steel 6.4 edits direct EDU values. Load an original SS6.4 EDU file or
paste a unit to start from stock stats, or start with a blank entry. The editor
keeps fields and comments outside its form when exporting an imported entry.

The checked-in 0.2 tables are the November 29, 2026 snapshot of the Combat
Reforged Bible. Numeric rules can be checked without a browser with
`node tests/test_system_rules.cjs`.
