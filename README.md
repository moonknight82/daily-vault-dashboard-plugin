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
- Prefixes commands with `Daily Dashboard:` in the command palette.
- Adds template routes for fleeting, working, evergreen, and project note bodies.
- Adds `Daily Dashboard: Undo Last Plugin Action` for metadata fixes, source links, and MOC additions.
- Adds `Daily Dashboard: Route Source Intelligently`.
- Adds Daily Review mode for created-today notes, stale captures, source decisions, and possible duplicate notes.
- Escalates untriaged fleeting notes after 20 days by default.
- Adds project attention scores with concrete reasons in Project Cockpit.
- Adds rules-based routing suggestions via `Where Should This Go?`.
- Adds capture intent modes for thoughts, questions, project ideas, observations, tasks, and quotes.
- Adds possible note collision detection and conservative note merge support.
- Adds weekly vault digest generation.

## Commands

- `Daily Dashboard: Open Dashboard`
- `Daily Dashboard: Quick Capture Fleeting Note`
- `Daily Dashboard: Route Current Note`
- `Daily Dashboard: Create Working Note From Source`
- `Daily Dashboard: Promote Working Note To Evergreen`
- `Daily Dashboard: Link Source To Existing Note`
- `Daily Dashboard: Show Unprocessed / Unconnected Sources`
- `Daily Dashboard: Show Daily Review`
- `Daily Dashboard: Show New Clipper Captures`
- `Daily Dashboard: Show Metadata Doctor`
- `Daily Dashboard: Show Project Cockpit`
- `Daily Dashboard: Show MOC Suggestions`
- `Daily Dashboard: Show Routing Suggestions`
- `Daily Dashboard: Show Note Collisions`
- `Daily Dashboard: Route Source Intelligently`
- `Daily Dashboard: Attach Current Note To Project`
- `Daily Dashboard: Promote Fleeting Note To Working Note`
- `Daily Dashboard: Promote Fleeting Note To Project Note`
- `Daily Dashboard: Promote Fleeting Note To Evergreen Seed`
- `Daily Dashboard: Show Recent Plugin Actions`
- `Daily Dashboard: Undo Last Route`
- `Daily Dashboard: Undo Last Plugin Action`
- `Daily Dashboard: Create Missing Route Folders`
- `Daily Dashboard: Create Weekly Digest`
- `Daily Dashboard: Open Obsidian Clipper Handoff`

## Source-Specific Routing

`Route Source Intelligently` chooses a destination from the route settings by looking at the note path, source type, category, and URL metadata.

Current defaults:

- Readwise articles -> `Sources/Readwise/Articles`
- Readwise books -> `Sources/Readwise/Books`
- Readwise tweets -> `Sources/Readwise/Tweets`
- MusicBrainz, Last.fm, or album-like sources -> `Sources/Albums`
- Other web captures -> `Sources/Clippings`

## Default Fleeting Note Frontmatter

```yaml
type: fleeting
status: untriaged
capture_intent: thought
created:
project:
area:
tags: []
```
