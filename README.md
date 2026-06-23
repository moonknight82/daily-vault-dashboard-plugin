# Daily Vault Dashboard

Obsidian plugin for keeping a PARA-style vault from scattering notes.

## Install

Copy this repository into:

```text
<vault>/.obsidian/plugins/daily-vault-dashboard
```

Then reload Obsidian and enable **Daily Vault Dashboard** from Community Plugins.

## Current Slice

- Opens a right-sidebar Daily Vault Dashboard.
- Adds a `Quick Capture Fleeting Note` command.
- Saves fleeting notes to `00.Inbox/Fleeting Notes` by default.
- Adds a `Route Current Note` command.
- Surfaces untriaged notes, recent notes, project home candidates, and notes missing a `type`.
- Uses existing project, area, and resource folders as routing choices.
- Adds dashboard triage buttons: `Route`, `Done`, `Archive`, and `Working`.
- Routes working notes to `05.Notes/Working Notes` by default.
- Adds editable route rules for the main vault paths.
- Logs create, route, promote, and metadata-update actions.
- Adds `Undo Last Route`.
- Adds the Sources-to-Notes commands:
  - `Create Working Note From Source`
  - `Promote Working Note To Evergreen`
  - `Show Unprocessed / Unconnected Sources`
- Adds `Open Obsidian Clipper Handoff`, which delegates web capture setup to the existing Clipper plugin.
- Adds `Link Source To Existing Note` with reciprocal links and optional processed status.
- Adds `Show New Clipper Captures` for post-capture routing from the inbox.
- Adds `Show Metadata Doctor` for safe metadata and folder hygiene checks.
- Adds `Show Project Cockpit` for project status, recent notes, open tasks, and next actions.
- Adds `Attach Current Note To Project`.
- Adds explicit fleeting-note promotions to working note, project note, and evergreen seed.
- Adds `Show MOC Suggestions`.
- Adds Metadata Doctor checks against the editable tag registry path.

## Commands

- `Open Daily Vault Dashboard`
- `Quick Capture Fleeting Note`
- `Route Current Note`
- `Create Working Note From Source`
- `Promote Working Note To Evergreen`
- `Link Source To Existing Note`
- `Show Unprocessed / Unconnected Sources`
- `Show New Clipper Captures`
- `Show Metadata Doctor`
- `Show Project Cockpit`
- `Show MOC Suggestions`
- `Attach Current Note To Project`
- `Promote Fleeting Note To Working Note`
- `Promote Fleeting Note To Project Note`
- `Promote Fleeting Note To Evergreen Seed`
- `Show Recent Plugin Actions`
- `Undo Last Route`
- `Create Missing Route Folders`
- `Open Obsidian Clipper Handoff`

## Default Fleeting Note Frontmatter

```yaml
type: fleeting
status: untriaged
created:
project:
area:
tags: []
```

## Likely Next Steps

- Add source-specific routing defaults such as `Sources/Clippings`.
- Add richer source-specific routing defaults.
- Add deeper MOC creation workflows.
- Expand undo coverage beyond route actions.
