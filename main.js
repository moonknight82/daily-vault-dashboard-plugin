const {
  App,
  ItemView,
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  TFolder,
  normalizePath
} = require("obsidian");

const VIEW_TYPE_DAILY_DASHBOARD = "daily-vault-dashboard-view";

const DEFAULT_ROUTES = {
  inbox: "00.Inbox",
  fleeting: "00.Inbox/Fleeting Notes",
  "working-note": "05.Notes/Working Notes",
  evergreen: "05.Notes/Evergreen",
  mocs: "05.Notes/MOCs",
  notes: "05.Notes",
  sources: "Sources",
  "source:article": "Sources/Clippings",
  "source:album": "Sources/Albums",
  "source:readwise-article": "Sources/Readwise/Articles",
  "source:readwise-book": "Sources/Readwise/Books",
  "source:readwise-tweet": "Sources/Readwise/Tweets",
  projects: "01.Projects",
  areas: "02.Areas",
  resources: "03.Resources",
  "tag-registry": "05.Notes/Tag Registry.md",
  "template:fleeting": "Templates/Fleeting_Template.md",
  "template:working-note": "",
  "template:evergreen": "Templates/Kepano_Templates/Evergreen Template.md",
  "template:project": "Templates/Kepano_Templates/Project Template.md",
  digests: "00.Inbox/Digests",
  archive: "04.Archive"
};

const DEFAULT_SETTINGS = {
  routes: DEFAULT_ROUTES,
  openOnStartup: false,
  actionLog: [],
  maxActionLogEntries: 100,
  metadataDoctorInboxAgeDays: 20,
  staleCaptureAgeDays: 20
};

const CAPTURE_INTENTS = {
  thought: {
    label: "Thought",
    prompt: "Stray thought, observation, or remember-this-later fragment..."
  },
  question: {
    label: "Question",
    prompt: "A question you want to investigate later..."
  },
  "project-idea": {
    label: "Project Idea",
    prompt: "A possible project, experiment, article, workflow, or build..."
  },
  observation: {
    label: "Observation",
    prompt: "Something noticed in the world, a pattern, or a tiny signal..."
  },
  task: {
    label: "Task",
    prompt: "A task or next action to decide on later..."
  },
  quote: {
    label: "Quote",
    prompt: "A quote, excerpt, or line worth preserving..."
  }
};

module.exports = class DailyVaultDashboardPlugin extends Plugin {
  async onload() {
    this.settings = this.normalizeSettings(await this.loadData());

    this.registerView(
      VIEW_TYPE_DAILY_DASHBOARD,
      (leaf) => new DailyDashboardView(leaf, this)
    );

    this.addRibbonIcon("layout-dashboard", "Open Daily Vault Dashboard", () => {
      this.activateDashboard();
    });

    this.addCommand({
      id: "open-daily-vault-dashboard",
      name: "Daily Dashboard: Open Dashboard",
      callback: () => this.activateDashboard()
    });

    this.addCommand({
      id: "quick-capture-fleeting-note",
      name: "Daily Dashboard: Quick Capture Fleeting Note",
      callback: () => new QuickCaptureModal(this.app, this).open()
    });

    this.addCommand({
      id: "create-working-note-from-source",
      name: "Daily Dashboard: Create Working Note From Source",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file || !this.isSourceFile(file)) return false;
        if (!checking) this.createWorkingNoteFromSource(file);
        return true;
      }
    });

    this.addCommand({
      id: "promote-working-note-to-evergreen",
      name: "Daily Dashboard: Promote Working Note To Evergreen",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file || !this.isWorkingNoteFile(file)) return false;
        if (!checking) this.promptPromoteWorkingNote(file);
        return true;
      }
    });

    this.addCommand({
      id: "route-current-note",
      name: "Daily Dashboard: Route Current Note",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file) return false;
        if (!checking) new RouteNoteModal(this.app, this, file).open();
        return true;
      }
    });

    this.addCommand({
      id: "show-unprocessed-unconnected-sources",
      name: "Daily Dashboard: Show Unprocessed / Unconnected Sources",
      callback: () => new SourcePipelineModal(this.app, this).open()
    });

    this.addCommand({
      id: "show-daily-review",
      name: "Daily Dashboard: Show Daily Review",
      callback: () => new DailyReviewModal(this.app, this).open()
    });

    this.addCommand({
      id: "link-source-to-existing-note",
      name: "Daily Dashboard: Link Source To Existing Note",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file || !this.isSourceFile(file)) return false;
        if (!checking) this.linkSourceToExistingNote(file);
        return true;
      }
    });

    this.addCommand({
      id: "route-source-intelligently",
      name: "Daily Dashboard: Route Source Intelligently",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file) return false;
        if (!checking) this.routeSourceIntelligently(file);
        return true;
      }
    });

    this.addCommand({
      id: "show-new-clipper-captures",
      name: "Daily Dashboard: Show New Clipper Captures",
      callback: () => new ClipperCapturesModal(this.app, this).open()
    });

    this.addCommand({
      id: "show-metadata-doctor",
      name: "Daily Dashboard: Show Metadata Doctor",
      callback: () => new MetadataDoctorModal(this.app, this).open()
    });

    this.addCommand({
      id: "show-project-cockpit",
      name: "Daily Dashboard: Show Project Cockpit",
      callback: () => new ProjectCockpitModal(this.app, this).open()
    });

    this.addCommand({
      id: "show-moc-suggestions",
      name: "Daily Dashboard: Show MOC Suggestions",
      callback: () => new MocSuggestionsModal(this.app, this).open()
    });

    this.addCommand({
      id: "show-routing-suggestions",
      name: "Daily Dashboard: Show Routing Suggestions",
      callback: () => new RoutingSuggestionsModal(this.app, this).open()
    });

    this.addCommand({
      id: "show-note-collisions",
      name: "Daily Dashboard: Show Note Collisions",
      callback: () => new NoteCollisionsModal(this.app, this).open()
    });

    this.addCommand({
      id: "attach-current-note-to-project",
      name: "Daily Dashboard: Attach Current Note To Project",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file) return false;
        if (!checking) this.attachCurrentNoteToProject(file);
        return true;
      }
    });

    this.addCommand({
      id: "promote-fleeting-note-to-working-note",
      name: "Daily Dashboard: Promote Fleeting Note To Working Note",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file || !this.isFleetingFile(file)) return false;
        if (!checking) this.promoteFleetingToWorkingNote(file);
        return true;
      }
    });

    this.addCommand({
      id: "promote-fleeting-note-to-project-note",
      name: "Daily Dashboard: Promote Fleeting Note To Project Note",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file || !this.isFleetingFile(file)) return false;
        if (!checking) this.promoteFleetingToProjectNote(file);
        return true;
      }
    });

    this.addCommand({
      id: "promote-fleeting-note-to-evergreen-seed",
      name: "Daily Dashboard: Promote Fleeting Note To Evergreen Seed",
      checkCallback: (checking) => {
        const file = this.getActiveMarkdownFile();
        if (!file || !this.isFleetingFile(file)) return false;
        if (!checking) this.promoteFleetingToEvergreenSeed(file);
        return true;
      }
    });

    this.addCommand({
      id: "show-recent-plugin-actions",
      name: "Daily Dashboard: Show Recent Plugin Actions",
      callback: () => new ActionLogModal(this.app, this).open()
    });

    this.addCommand({
      id: "undo-last-route",
      name: "Daily Dashboard: Undo Last Route",
      callback: () => this.undoLastRoute()
    });

    this.addCommand({
      id: "undo-last-plugin-action",
      name: "Daily Dashboard: Undo Last Plugin Action",
      callback: () => this.undoLastPluginAction()
    });

    this.addCommand({
      id: "create-missing-route-folders",
      name: "Daily Dashboard: Create Missing Route Folders",
      callback: () => this.createMissingRouteFolders()
    });

    this.addCommand({
      id: "create-weekly-digest",
      name: "Daily Dashboard: Create Weekly Digest",
      callback: async () => {
        const file = await this.createWeeklyDigest();
        if (file) await this.app.workspace.getLeaf(false).openFile(file);
      }
    });

    this.addCommand({
      id: "open-obsidian-clipper-handoff",
      name: "Daily Dashboard: Open Obsidian Clipper Handoff",
      callback: () => this.openClipperHandoff()
    });

    this.addSettingTab(new DailyDashboardSettingTab(this.app, this));

    if (this.settings.openOnStartup) {
      this.app.workspace.onLayoutReady(() => this.activateDashboard());
    }
  }

  async onunload() {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_DAILY_DASHBOARD);
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  normalizeSettings(saved) {
    const data = saved || {};
    const settings = Object.assign({}, DEFAULT_SETTINGS, data);
    settings.routes = Object.assign({}, DEFAULT_ROUTES, data.routes || {});
    settings.actionLog = Array.isArray(data.actionLog) ? data.actionLog : [];

    const legacyRouteMap = {
      inboxFolder: "fleeting",
      projectsFolder: "projects",
      areasFolder: "areas",
      resourcesFolder: "resources",
      workingNotesFolder: "working-note",
      archiveFolder: "archive",
      sourcesFolder: "sources"
    };

    for (const [legacyKey, routeKey] of Object.entries(legacyRouteMap)) {
      if (data[legacyKey]) settings.routes[routeKey] = normalizePath(data[legacyKey]);
    }

    return settings;
  }

  getRoute(routeKey) {
    return normalizePath(this.settings.routes[routeKey] || DEFAULT_ROUTES[routeKey] || "");
  }

  async setRoute(routeKey, value) {
    this.settings.routes[routeKey] = normalizePath(value.trim());
    await this.saveSettings();
  }

  async activateDashboard() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_DAILY_DASHBOARD)[0];
    if (existing) {
      this.app.workspace.revealLeaf(existing);
      if (existing.view instanceof DailyDashboardView) {
        await existing.view.refresh();
      }
      return;
    }

    const leaf = this.app.workspace.getRightLeaf(false) || this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE_DAILY_DASHBOARD, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  getActiveMarkdownFile() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    return view && view.file instanceof TFile ? view.file : null;
  }

  async ensureFolder(folderPath) {
    const normalized = normalizePath(folderPath);
    if (!normalized) return;
    const parts = normalized.split("/");
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  async ensureFolderForAction(folderPath, actionLabel) {
    const normalized = normalizePath(folderPath);
    if (!normalized) return false;

    const existing = this.app.vault.getAbstractFileByPath(normalized);
    if (existing instanceof TFolder) return true;
    if (existing) {
      new Notice(`${normalized} exists, but it is not a folder.`);
      return false;
    }

    const confirmed = await confirmModal(this.app, {
      title: "Create Missing Folder?",
      message: `${actionLabel} needs this folder:\n\n${normalized}`,
      confirmText: "Create Folder"
    });

    if (!confirmed) {
      new Notice("Action cancelled.");
      return false;
    }

    await this.ensureFolder(normalized);
    return true;
  }

  async createMissingRouteFolders() {
    const routeEntries = Object.entries(this.settings.routes);
    let created = 0;

    for (const [, folderPath] of routeEntries) {
      const normalized = normalizePath(folderPath);
      if (!normalized) continue;
      if (!this.app.vault.getAbstractFileByPath(normalized)) {
        await this.ensureFolder(normalized);
        created += 1;
      }
    }

    new Notice(created ? `Created ${created} route folder${created === 1 ? "" : "s"}.` : "All route folders already exist.");
  }

  getFrontmatter(file) {
    const cache = this.app.metadataCache.getFileCache(file);
    return clonePlainObject(cache && cache.frontmatter ? cache.frontmatter : {});
  }

  async logAction(entry) {
    const action = Object.assign({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      timestamp: new Date().toISOString()
    }, entry);

    const maxEntries = this.settings.maxActionLogEntries || DEFAULT_SETTINGS.maxActionLogEntries;
    this.settings.actionLog = [action].concat(this.settings.actionLog || []).slice(0, maxEntries);
    await this.saveSettings();
    return action;
  }

  async undoLastRoute() {
    const action = (this.settings.actionLog || []).find((entry) => entry.action === "route" && !entry.undone);
    if (!action) {
      new Notice("No route action to undo.");
      return;
    }

    const currentFile = this.app.vault.getAbstractFileByPath(action.destinationPath);
    if (!(currentFile instanceof TFile)) {
      new Notice("Cannot undo: routed file was not found.");
      return;
    }

    if (this.app.vault.getAbstractFileByPath(action.sourcePath)) {
      new Notice("Cannot undo: original path already exists.");
      return;
    }

    const sourceFolder = parentPath(action.sourcePath);
    if (sourceFolder && !(await this.ensureFolderForAction(sourceFolder, "Undo last route"))) return;

    await this.app.fileManager.renameFile(currentFile, action.sourcePath);
    const restoredFile = this.app.vault.getAbstractFileByPath(action.sourcePath);
    if (restoredFile instanceof TFile) {
      await this.replaceFrontmatter(restoredFile, action.frontmatterBefore || {});
    }

    action.undone = true;
    await this.logAction({
      action: "undo-route",
      command: "Undo Last Route",
      sourcePath: action.destinationPath,
      destinationPath: action.sourcePath,
      relatedActionId: action.id
    });
    new Notice("Last route undone.");
  }

  async undoLastPluginAction() {
    const action = (this.settings.actionLog || []).find((entry) => !entry.undone && this.canUndoAction(entry));
    if (!action) {
      new Notice("No undoable plugin action found.");
      return;
    }

    try {
      if (action.action === "route") {
        await this.undoRouteAction(action);
      } else if (action.action === "update-frontmatter" || action.action === "append-section") {
        await this.undoFrontmatterOrBodyAction(action);
      } else if (action.action === "link-source" || action.action === "update-moc" || action.action === "merge-note") {
        await this.undoBodySnapshotAction(action);
      } else {
        new Notice("That action type is not undoable yet.");
        return;
      }
    } catch (error) {
      console.error(error);
      new Notice(`Undo failed: ${error.message}`);
      return;
    }

    action.undone = true;
    await this.logAction({
      action: "undo-action",
      command: "Daily Dashboard: Undo Last Plugin Action",
      sourcePath: action.destinationPath || action.sourcePath,
      relatedActionId: action.id
    });
    new Notice("Last plugin action undone.");
  }

  canUndoAction(action) {
    return ["route", "update-frontmatter", "append-section", "link-source", "update-moc", "merge-note"].includes(action.action);
  }

  async undoRouteAction(action) {
    const currentFile = this.app.vault.getAbstractFileByPath(action.destinationPath);
    if (!(currentFile instanceof TFile)) throw new Error("Routed file was not found.");
    if (this.app.vault.getAbstractFileByPath(action.sourcePath)) throw new Error("Original path already exists.");

    const sourceFolder = parentPath(action.sourcePath);
    if (sourceFolder && !(await this.ensureFolderForAction(sourceFolder, "Undo route action"))) return;
    await this.app.fileManager.renameFile(currentFile, action.sourcePath);
    const restoredFile = this.app.vault.getAbstractFileByPath(action.sourcePath);
    if (restoredFile instanceof TFile && action.frontmatterBefore) {
      await this.replaceFrontmatter(restoredFile, action.frontmatterBefore);
    }
  }

  async undoFrontmatterOrBodyAction(action) {
    const path = action.destinationPath || action.sourcePath;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) throw new Error("Action file was not found.");
    if (action.bodyBefore !== undefined) {
      await this.app.vault.modify(file, action.bodyBefore);
    }
    if (action.frontmatterBefore) {
      await this.replaceFrontmatter(file, action.frontmatterBefore);
    }
  }

  async undoBodySnapshotAction(action) {
    const snapshots = action.bodySnapshotsBefore || {};
    for (const [path, body] of Object.entries(snapshots)) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) await this.app.vault.modify(file, body);
    }

    const frontmatterSnapshots = action.frontmatterSnapshotsBefore || {};
    for (const [path, frontmatter] of Object.entries(frontmatterSnapshots)) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) await this.replaceFrontmatter(file, frontmatter);
    }
  }

  async getTemplateBody(routeKey) {
    const templatePath = this.getRoute(routeKey);
    if (!templatePath) return "";
    const file = this.app.vault.getAbstractFileByPath(templatePath);
    if (!(file instanceof TFile)) return "";
    const content = await this.app.vault.cachedRead(file);
    return stripFrontmatter(content).trim();
  }

  async templateOrFallback(routeKey, fallback, replacements = {}) {
    const template = await this.getTemplateBody(routeKey);
    return interpolateTemplate(template || fallback, replacements).trim();
  }

  async createFleetingNote({ title, body, project, area, intent }) {
    const created = new Date();
    const date = formatDate(created);
    const time = formatTime(created);
    const safeTitle = sanitizeFileName(title || firstMeaningfulLine(body) || "Fleeting Note");
    const captureIntent = CAPTURE_INTENTS[intent] ? intent : "thought";
    const folder = this.getRoute("fleeting");
    if (!(await this.ensureFolderForAction(folder, "Quick Capture"))) return null;

    let path = normalizePath(`${folder}/${date} ${time} - ${safeTitle}.md`);
    path = await this.nextAvailablePath(path);

    const bodyTemplate = await this.templateOrFallback("template:fleeting", "{{body}}", {
      title: safeTitle,
      body: body.trim(),
      created: created.toISOString()
    });

    const content = [
      "---",
      "type: fleeting",
      "status: untriaged",
      `capture_intent: ${quoteYaml(captureIntent)}`,
      `created: ${created.toISOString()}`,
      `project: ${project ? quoteYaml(project) : ""}`,
      `area: ${area ? quoteYaml(area) : ""}`,
      "tags: []",
      "---",
      "",
      `# ${safeTitle}`,
      "",
      `Intent: ${CAPTURE_INTENTS[captureIntent].label}`,
      "",
      bodyTemplate || body.trim(),
      ""
    ].join("\n");

    const file = await this.app.vault.create(path, content);
    await this.logAction({
      action: "create",
      command: "Quick Capture Fleeting Note",
      destinationPath: file.path,
      frontmatterAfter: this.getFrontmatter(file)
    });
    new Notice("Fleeting note captured.");
    return file;
  }

  getPotentialCollisionsForTitle(title, limit = 5) {
    const normalized = normalizeTitleForComparison(title);
    if (!normalized || normalized.length < 4) return [];

    return this.app.vault.getMarkdownFiles()
      .filter((file) => !isPathInFolder(file.path, this.getRoute("archive")))
      .map((file) => ({
        file,
        score: titleSimilarity(normalized, file.basename)
      }))
      .filter((match) => match.score >= 0.62)
      .sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path))
      .slice(0, limit);
  }

  async nextAvailablePath(path) {
    if (!this.app.vault.getAbstractFileByPath(path)) return path;
    const dot = path.lastIndexOf(".");
    const base = dot === -1 ? path : path.slice(0, dot);
    const ext = dot === -1 ? "" : path.slice(dot);
    let index = 2;
    while (this.app.vault.getAbstractFileByPath(`${base} ${index}${ext}`)) {
      index += 1;
    }
    return `${base} ${index}${ext}`;
  }

  async listDashboardData() {
    const files = this.app.vault.getMarkdownFiles();
    const metadata = this.app.metadataCache;
    const inboxFolder = this.getRoute("inbox");
    const fleetingFolder = this.getRoute("fleeting");
    const projectsFolder = this.getRoute("projects");
    const today = formatDate(new Date());
    const metadataIssues = [];
    const tagRegistry = await this.readTagRegistry();

    const rows = files.map((file) => {
      const cache = metadata.getFileCache(file);
      const fm = cache && cache.frontmatter ? cache.frontmatter : {};
      const row = { file, fm, stat: file.stat, cache: cache || {} };
      metadataIssues.push(...this.getMetadataIssuesForRow(row, tagRegistry));
      return row;
    });

    const mocSuggestions = this.getMocSuggestions(rows);
    const routingSuggestions = this.getRoutingSuggestions(rows);
    const noteCollisions = this.getNoteCollisions(rows);
    const staleCaptureAgeDays = this.settings.staleCaptureAgeDays || DEFAULT_SETTINGS.staleCaptureAgeDays;
    const staleCaptures = rows
      .filter((row) => this.isFleetingFile(row.file))
      .filter((row) => !["processed", "archived", "routed", "promoted"].includes(row.fm.status))
      .filter((row) => ageInDays(row.stat.ctime) >= staleCaptureAgeDays || ageInDays(row.stat.mtime) >= staleCaptureAgeDays)
      .sort(byModifiedAsc);

    const data = {
      all: rows,
      inbox: rows
        .filter((row) => isPathInFolder(row.file.path, inboxFolder))
        .sort(byModifiedDesc),
      fleeting: rows
        .filter((row) => row.fm.type === "fleeting" || isPathInFolder(row.file.path, fleetingFolder))
        .sort(byModifiedDesc),
      untriaged: rows
        .filter((row) => row.fm.status === "untriaged" || (row.fm.type === "fleeting" && !["processed", "archived", "routed"].includes(row.fm.status)))
        .sort(byModifiedDesc),
      projects: rows
        .filter((row) => row.fm.type === "project" || parentPath(row.file.path) === projectsFolder)
        .sort(byModifiedDesc),
      recent: rows.slice().sort(byModifiedDesc).slice(0, 10),
      createdToday: rows
        .filter((row) => formatDate(new Date(row.stat.ctime)) === today)
        .sort(byModifiedDesc),
      missingType: rows
        .filter((row) => !row.fm.type)
        .sort(byModifiedDesc),
      unprocessedSources: rows
        .filter((row) => this.isSourceFile(row.file) && this.sourceNeedsAttention(row))
        .sort(byModifiedDesc),
      clipperCaptures: rows
        .filter((row) => this.isNewClipperCapture(row))
        .sort(byModifiedDesc),
      metadataIssues: metadataIssues
        .sort(byModifiedDesc),
      mocSuggestions: mocSuggestions
        .sort(byModifiedDesc),
      routingSuggestions,
      noteCollisions,
      staleCaptures
    };

    data.dailyReviewItems = this.getDailyReviewItems(data);
    return data;
  }

  getDailyReviewItems(data) {
    const items = [];

    for (const row of data.createdToday.slice(0, 6)) {
      items.push({
        id: `created:${row.file.path}`,
        kind: "created",
        label: "Created today",
        message: "Decide whether this needs routing, promotion, or nothing.",
        row,
        file: row.file,
        stat: row.stat
      });
    }

    for (const row of data.untriaged.slice(0, 8)) {
      items.push({
        id: `triage:${row.file.path}`,
        kind: "triage",
        label: this.staleCaptureLabel(row),
        message: "Fleeting note still needs a decision.",
        row,
        file: row.file,
        stat: row.stat
      });
    }

    for (const row of data.unprocessedSources.slice(0, 6)) {
      items.push({
        id: `source:${row.file.path}`,
        kind: "source",
        label: "Source queue",
        message: this.sourceConnectedToNotes(row.file) ? "Source is connected but not processed." : "Source is not connected to notes yet.",
        row,
        file: row.file,
        stat: row.stat
      });
    }

    for (const collision of data.noteCollisions.slice(0, 4)) {
      items.push({
        id: collision.id,
        kind: "collision",
        label: "Possible duplicate",
        message: collision.message,
        collision,
        file: collision.file,
        stat: collision.stat
      });
    }

    const seen = new Set();
    return items
      .filter((item) => {
        const key = item.kind === "collision" ? item.id : item.file.path;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => b.stat.mtime - a.stat.mtime)
      .slice(0, 18);
  }

  staleCaptureLabel(row) {
    const age = Math.floor(Math.max(ageInDays(row.stat.ctime), ageInDays(row.stat.mtime)));
    const threshold = this.settings.staleCaptureAgeDays || DEFAULT_SETTINGS.staleCaptureAgeDays;
    if (age >= threshold) return `Stale capture (${age}d)`;
    if (age >= Math.max(1, threshold - 5)) return `Aging capture (${age}d)`;
    return "Needs triage";
  }

  getMetadataIssuesForRow(row, tagRegistry = new Set()) {
    const issues = [];
    const fm = row.fm || {};
    const path = row.file.path;
    const tags = normalizeTags(fm.tags);
    const inboxAgeDays = this.settings.metadataDoctorInboxAgeDays || DEFAULT_SETTINGS.metadataDoctorInboxAgeDays;

    if (!fm.type) {
      issues.push(this.issue(row, "missing-type", "Missing type", "Add type based on folder"));
    }

    if (!fm.status) {
      issues.push(this.issue(row, "missing-status", "Missing status", "Add default status"));
    }

    if (this.isSourceFile(row.file) && !fm.source_type) {
      issues.push(this.issue(row, "source-missing-source-type", "Source missing source_type", "Infer source_type"));
    }

    if (this.isWorkingNoteFile(row.file) && !fm.source) {
      issues.push(this.issue(row, "working-note-missing-source", "Working note missing source", "Add source placeholder"));
    }

    if ((fm.type === "evergreen" || isPathInFolder(path, this.getRoute("evergreen"))) && !this.noteHasAnyLinks(row)) {
      issues.push(this.issue(row, "evergreen-no-links", "Evergreen note has no links", "Add Links section"));
    }

    if (isPathInFolder(path, this.getRoute("inbox")) && !isPathInFolder(path, `${this.getRoute("inbox")}/Processing`) && ageInDays(row.stat.mtime) > inboxAgeDays) {
      issues.push(this.issue(row, "old-inbox-note", `Inbox note older than ${inboxAgeDays} days`, "Open note"));
    }

    if (fm.type === "working-note" && !isPathInFolder(path, this.getRoute("working-note"))) {
      issues.push(this.issue(row, "wrong-folder-working-note", "Working note outside working-note route", "Route to working notes"));
    }

    if (fm.type === "evergreen" && !isPathInFolder(path, this.getRoute("evergreen"))) {
      issues.push(this.issue(row, "wrong-folder-evergreen", "Evergreen note outside evergreen route", "Route to evergreen"));
    }

    if (fm.type === "source" && !isPathInFolder(path, this.getRoute("sources"))) {
      issues.push(this.issue(row, "wrong-folder-source", "Source note outside sources route", "Route to sources"));
    }

    if (tags.some((tag) => tag !== tag.toLowerCase() || tag.includes("_"))) {
      issues.push(this.issue(row, "noncanonical-tags", "Tags should be lowercase kebab-case", "Normalize tags"));
    }

    if (tags.some(isPlaceholderTag)) {
      issues.push(this.issue(row, "placeholder-tags", "Placeholder or artifact tags found", "Normalize tags"));
    }

    const unregisteredTags = tags
      .map(normalizeTag)
      .filter((tag) => tag && !isLikelyImportArtifactTag(tag) && tagRegistry.size && !tagRegistry.has(tag));
    if (unregisteredTags.length) {
      const issue = this.issue(row, "tag-not-in-registry", `Tags not in registry: ${uniqueStrings(unregisteredTags).join(", ")}`, "Open registry");
      issue.tags = uniqueStrings(unregisteredTags);
      issues.push(issue);
    }

    return issues;
  }

  issue(row, kind, message, fixLabel) {
    return {
      id: `${kind}:${row.file.path}`,
      kind,
      message,
      fixLabel,
      file: row.file,
      fm: row.fm,
      stat: row.stat
    };
  }

  noteHasAnyLinks(row) {
    const cache = row.cache || this.app.metadataCache.getFileCache(row.file) || {};
    return Boolean(
      (Array.isArray(cache.links) && cache.links.length) ||
      (Array.isArray(cache.embeds) && cache.embeds.length)
    );
  }

  async readTagRegistry() {
    const registryFile = this.app.vault.getAbstractFileByPath(this.getRoute("tag-registry"));
    if (!(registryFile instanceof TFile)) return new Set();

    const content = await this.app.vault.cachedRead(registryFile);
    const tags = new Set();
    for (const line of content.split("\n")) {
      const match = line.trim().match(/^-\s+`([^`\n]+)`(?::|\s*$)/);
      if (!match) continue;
      const tag = normalizeTag(match[1]);
      if (tag && !tag.includes(" ")) tags.add(tag);
    }
    return tags;
  }

  getMocSuggestions(rows) {
    const mocs = rows.filter((row) => this.isMocFile(row.file));
    const evergreen = rows.filter((row) => this.isEvergreenFile(row.file));
    const notes = rows.filter((row) => isPathInFolder(row.file.path, this.getRoute("notes")));
    const suggestions = [];

    for (const row of evergreen) {
      if (!mocs.some((moc) => this.fileLinksTo(moc.file, row.file))) {
        suggestions.push({
          id: `evergreen-unlinked:${row.file.path}`,
          kind: "evergreen-unlinked",
          message: "Evergreen note is not linked from any MOC",
          file: row.file,
          stat: row.stat,
          targetMoc: null
        });
      }
    }

    for (const moc of mocs) {
      if (ageInDays(moc.stat.mtime) > 90) {
        suggestions.push({
          id: `stale-moc:${moc.file.path}`,
          kind: "stale-moc",
          message: "MOC has not been updated in 90+ days",
          file: moc.file,
          stat: moc.stat,
          targetMoc: moc.file
        });
      }
    }

    for (const moc of mocs) {
      const mocTags = normalizeTags(moc.fm.tags).map(normalizeTag);
      if (!mocTags.length) continue;
      for (const row of evergreen.concat(notes)) {
        if (row.file.path === moc.file.path || this.fileLinksTo(moc.file, row.file)) continue;
        const shared = normalizeTags(row.fm.tags).map(normalizeTag).filter((tag) => mocTags.includes(tag));
        if (shared.length) {
          suggestions.push({
            id: `tag-match:${moc.file.path}:${row.file.path}`,
            kind: "tag-match",
            message: `Shares tags with ${moc.file.basename}: ${uniqueStrings(shared).join(", ")}`,
            file: row.file,
            stat: row.stat,
            targetMoc: moc.file,
            tags: uniqueStrings(shared)
          });
        }
      }
    }

    const clusters = new Map();
    for (const row of evergreen.concat(notes)) {
      for (const tag of normalizeTags(row.fm.tags).map(normalizeTag).filter(Boolean)) {
        if (isLikelyImportArtifactTag(tag)) continue;
        const list = clusters.get(tag) || [];
        list.push(row);
        clusters.set(tag, list);
      }
    }

    for (const [tag, clusterRows] of clusters.entries()) {
      if (clusterRows.length < 3) continue;
      const hasLikelyMoc = mocs.some((moc) => normalizeMocName(moc.file.basename).includes(tag.split("/").pop()));
      if (hasLikelyMoc) continue;
      suggestions.push({
        id: `cluster:${tag}`,
        kind: "cluster",
        message: `${clusterRows.length} notes share tag ${tag}; may deserve a MOC`,
        file: clusterRows[0].file,
        stat: clusterRows[0].stat,
        targetMoc: null,
        tags: [tag],
        count: clusterRows.length
      });
    }

    return suggestions;
  }

  getRoutingSuggestions(rows) {
    const suggestions = [];
    const projectFolders = this.getProjectFolders();

    for (const row of rows) {
      const fm = row.fm || {};
      if (["processed", "archived", "routed", "promoted"].includes(fm.status)) continue;
      if (row.file.path.includes("/Templates/")) continue;

      const route = this.suggestRouteForRow(row, projectFolders);
      if (!route) continue;

      suggestions.push({
        id: `route:${row.file.path}:${route.targetKind}:${route.targetName || ""}`,
        file: row.file,
        row,
        stat: row.stat,
        targetKind: route.targetKind,
        targetName: route.targetName || "",
        typeValue: route.typeValue,
        statusValue: route.statusValue,
        score: route.score,
        reason: route.reason,
        message: `${capitalize(route.targetKind)}${route.targetName ? ` / ${route.targetName}` : ""}: ${route.reason}`
      });
    }

    return suggestions
      .sort((a, b) => b.score - a.score || b.stat.mtime - a.stat.mtime)
      .slice(0, 80);
  }

  suggestRouteForRow(row, projectFolders = this.getProjectFolders()) {
    const fm = row.fm || {};
    const text = [row.file.basename, row.file.path, fm.title, fm.project, fm.area, fm.source, fm.url, fm.URL, fm.source_type]
      .flat()
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (this.isSourceFile(row.file) || looksLikeUrl(fm.source) || looksLikeUrl(fm.url) || looksLikeUrl(fm.URL)) {
      const routeKey = this.inferSourceRouteKeyForFile(row.file);
      const targetFolder = this.getRoute(routeKey);
      return {
        targetKind: "source",
        targetName: sourceFolderRelativeName(this.getRoute("sources"), targetFolder),
        typeValue: "source",
        statusValue: fm.status || "unprocessed",
        score: 90,
        reason: `source metadata points to ${sourceFolderRelativeName(this.getRoute("sources"), targetFolder) || "Sources"}`
      };
    }

    const explicitProject = projectFolders.find((folder) => valueMentionsProject(fm.project, folder.name, `[[${folder.name}]]`));
    if (explicitProject) {
      return {
        targetKind: "project",
        targetName: explicitProject.name,
        typeValue: fm.type || "project-note",
        statusValue: fm.status || "active",
        score: 88,
        reason: "frontmatter already names this project"
      };
    }

    const titleProject = projectFolders.find((folder) => text.includes(folder.name.toLowerCase()));
    if (titleProject) {
      return {
        targetKind: "project",
        targetName: titleProject.name,
        typeValue: fm.type || "project-note",
        statusValue: fm.status || "active",
        score: 74,
        reason: "title or path matches a project folder"
      };
    }

    if (this.isFleetingFile(row.file)) {
      return {
        targetKind: "working-note",
        targetName: "",
        typeValue: "working-note",
        statusValue: "working",
        score: 45,
        reason: "untriaged fleeting note can become a working note"
      };
    }

    if (!fm.type && isPathInFolder(row.file.path, this.getRoute("inbox"))) {
      return {
        targetKind: "working-note",
        targetName: "",
        typeValue: "working-note",
        statusValue: "working",
        score: 38,
        reason: "inbox note has no type yet"
      };
    }

    return null;
  }

  getNoteCollisions(rows) {
    const candidates = rows
      .filter((row) => !isPathInFolder(row.file.path, this.getRoute("archive")))
      .filter((row) => !row.file.path.includes("/Templates/"))
      .map((row) => ({
        row,
        tokens: titleTokens(row.file.basename)
      }))
      .filter((entry) => entry.tokens.length);
    const pairs = new Map();
    const collisions = [];

    const tokenIndex = new Map();
    for (const entry of candidates) {
      for (const token of entry.tokens) {
        const bucket = tokenIndex.get(token) || [];
        bucket.push(entry.row);
        tokenIndex.set(token, bucket);
      }
    }

    for (const bucket of tokenIndex.values()) {
      for (let i = 0; i < bucket.length; i += 1) {
        for (let j = i + 1; j < bucket.length; j += 1) {
          const left = bucket[i];
          const right = bucket[j];
          const key = [left.file.path, right.file.path].sort().join("::");
          if (!pairs.has(key)) pairs.set(key, [left, right]);
        }
      }
    }

    for (const [left, right] of pairs.values()) {
        const similarity = titleSimilarity(left.file.basename, right.file.basename);
        if (similarity < 0.72) continue;

        collisions.push({
          id: `collision:${left.file.path}:${right.file.path}`,
          file: left.file,
          otherFile: right.file,
          stat: left.stat.mtime > right.stat.mtime ? left.stat : right.stat,
          score: Math.round(similarity * 100),
          message: `${left.file.basename} may overlap with ${right.file.basename} (${Math.round(similarity * 100)}% title match)`
        });
    }

    return collisions
      .sort((a, b) => b.score - a.score || b.stat.mtime - a.stat.mtime)
      .slice(0, 80);
  }

  isMocFile(file) {
    const fm = this.getFrontmatter(file);
    return fm.type === "moc" || isPathInFolder(file.path, this.getRoute("mocs")) || /\bMOC\b/i.test(file.basename);
  }

  isEvergreenFile(file) {
    const fm = this.getFrontmatter(file);
    return fm.type === "evergreen" || isPathInFolder(file.path, this.getRoute("evergreen"));
  }

  fileLinksTo(sourceFile, targetFile) {
    const links = this.app.metadataCache.resolvedLinks || {};
    return Boolean(links[sourceFile.path] && links[sourceFile.path][targetFile.path]);
  }

  async addSuggestionToChosenMoc(suggestion) {
    const mocs = this.app.vault.getMarkdownFiles().filter((file) => this.isMocFile(file));
    const targetMoc = await chooseMarkdownNoteModal(this.app, {
      title: "Choose MOC",
      placeholder: "Search MOCs...",
      files: mocs
    });
    if (!targetMoc) return;
    await this.addSuggestionToMoc(suggestion, targetMoc);
  }

  async addSuggestionToMoc(suggestion, targetMoc) {
    const before = this.getFrontmatter(targetMoc);
    const bodyBefore = await this.app.vault.read(targetMoc);
    const link = obsidianLink(suggestion.file);
    await this.appendLineIfMissing(targetMoc, link, [
      "",
      "## Suggested Links",
      "",
      `- ${link}`,
      ""
    ].join("\n"));

    await this.logAction({
      action: "update-moc",
      command: "Add MOC Suggestion",
      sourcePath: suggestion.file.path,
      destinationPath: targetMoc.path,
      linksAdded: [link],
      frontmatterBefore: before,
      frontmatterAfter: this.getFrontmatter(targetMoc),
      bodySnapshotsBefore: {
        [targetMoc.path]: bodyBefore
      },
      frontmatterSnapshotsBefore: {
        [targetMoc.path]: before
      }
    });
    new Notice(`Added ${suggestion.file.basename} to ${targetMoc.basename}.`);
  }

  getChildFolderNames(rootPath) {
    const root = this.app.vault.getAbstractFileByPath(normalizePath(rootPath));
    if (!(root instanceof TFolder)) return [];
    return root.children
      .filter((child) => child instanceof TFolder)
      .map((folder) => folder.name)
      .sort((a, b) => a.localeCompare(b));
  }

  getRoutingChoices(kind) {
    if (kind === "project") return this.getChildFolderNames(this.getRoute("projects"));
    if (kind === "area") return this.getChildFolderNames(this.getRoute("areas"));
    if (kind === "resource") return this.getChildFolderNames(this.getRoute("resources"));
    if (kind === "source") return this.getChildFolderNames(this.getRoute("sources"));
    return [];
  }

  isSourceFile(file) {
    const fm = this.getFrontmatter(file);
    return fm.type === "source" || isPathInFolder(file.path, this.getRoute("sources"));
  }

  isWorkingNoteFile(file) {
    const fm = this.getFrontmatter(file);
    return fm.type === "working-note" || isPathInFolder(file.path, this.getRoute("working-note"));
  }

  isFleetingFile(file) {
    const fm = this.getFrontmatter(file);
    return fm.type === "fleeting" || isPathInFolder(file.path, this.getRoute("fleeting"));
  }

  getProjectFolders() {
    const root = this.app.vault.getAbstractFileByPath(this.getRoute("projects"));
    if (!(root instanceof TFolder)) return [];
    return root.children
      .filter((child) => child instanceof TFolder)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  getProjectHomeFile(projectFolder) {
    const directFiles = projectFolder.children.filter((child) => child instanceof TFile && child.extension === "md");
    return directFiles.find((file) => file.basename === projectFolder.name) || directFiles[0] || null;
  }

  async getProjectSummaries() {
    const folders = this.getProjectFolders();
    const allFiles = this.app.vault.getMarkdownFiles();
    const sourceRoot = this.getRoute("sources");

    const summaries = [];
    for (const folder of folders) {
      const homeFile = this.getProjectHomeFile(folder);
      const projectLink = homeFile ? obsidianLink(homeFile) : `[[${folder.name}]]`;
      const projectFiles = allFiles.filter((file) => isPathInFolder(file.path, folder.path));
      const linkedFiles = allFiles.filter((file) => {
        if (isPathInFolder(file.path, folder.path)) return false;
        const fm = this.getFrontmatter(file);
        return valueMentionsProject(fm.project, folder.name, projectLink);
      });
      const relatedSources = linkedFiles.filter((file) => isPathInFolder(file.path, sourceRoot));
      const allProjectNotes = uniqueFiles(projectFiles.concat(linkedFiles));
      const recentNotes = allProjectNotes.slice().sort((a, b) => b.stat.mtime - a.stat.mtime).slice(0, 5);
      const latestMtime = allProjectNotes.reduce((latest, file) => Math.max(latest, file.stat.mtime), homeFile ? homeFile.stat.mtime : 0);
      const taskInfo = await this.getOpenTaskInfo(allProjectNotes.slice().sort((a, b) => b.stat.mtime - a.stat.mtime).slice(0, 20));
      const sourceRows = relatedSources.map((file) => ({
        file,
        fm: this.getFrontmatter(file),
        stat: file.stat,
        cache: this.app.metadataCache.getFileCache(file) || {}
      }));
      const openSourceCount = sourceRows.filter((row) => this.sourceNeedsAttention(row)).length;
      const attention = this.getProjectAttention({
        homeFile,
        latestMtime,
        nextAction: taskInfo.nextAction,
        openTaskCount: taskInfo.count,
        openSourceCount,
        noteCount: allProjectNotes.length
      });

      summaries.push({
        folder,
        homeFile,
        status: homeFile ? this.getFrontmatter(homeFile).status || "unknown" : "missing home",
        projectLink,
        noteCount: allProjectNotes.length,
        relatedSourceCount: relatedSources.length,
        openSourceCount,
        recentNotes,
        openTaskCount: taskInfo.count,
        nextAction: taskInfo.nextAction,
        attentionScore: attention.score,
        attentionReasons: attention.reasons,
        latestMtime,
        stalled: ageInDays(latestMtime) > 30
      });
    }

    return summaries.sort((a, b) => b.attentionScore - a.attentionScore || b.latestMtime - a.latestMtime);
  }

  getProjectAttention(summary) {
    let score = 0;
    const reasons = [];
    const daysIdle = summary.latestMtime ? Math.floor(ageInDays(summary.latestMtime)) : 999;

    if (!summary.homeFile) {
      score += 35;
      reasons.push("missing project home note");
    }

    if (!summary.nextAction) {
      score += 25;
      reasons.push("missing next action");
    }

    if (daysIdle > 30) {
      score += 25;
      reasons.push(`no edits in ${daysIdle} days`);
    } else if (daysIdle > 14) {
      score += 12;
      reasons.push(`quiet for ${daysIdle} days`);
    }

    if (summary.openSourceCount) {
      score += Math.min(20, summary.openSourceCount * 5);
      reasons.push(`${summary.openSourceCount} source${summary.openSourceCount === 1 ? "" : "s"} need attention`);
    }

    if (summary.openTaskCount > 8) {
      score += 10;
      reasons.push(`${summary.openTaskCount} open tasks`);
    }

    return {
      score: Math.min(100, score),
      reasons: reasons.length ? reasons : ["healthy"]
    };
  }

  async getOpenTaskInfo(files) {
    let count = 0;
    let nextAction = "";

    for (const file of files) {
      const content = await this.app.vault.cachedRead(file);
      const matches = content.match(/^\s*[-*]\s+\[\s\]\s+.+$/gm) || [];
      count += matches.length;
      if (!nextAction && matches[0]) {
        nextAction = matches[0].replace(/^\s*[-*]\s+\[\s\]\s+/, "").trim();
      }
    }

    return { count, nextAction };
  }

  sourceNeedsAttention(row) {
    return row.fm.status !== "processed" || !this.sourceConnectedToNotes(row.file);
  }

  isNewClipperCapture(row) {
    const fm = row.fm || {};
    if (!isPathInFolder(row.file.path, this.getRoute("inbox"))) return false;
    if (isPathInFolder(row.file.path, `${this.getRoute("inbox")}/Processing`)) return false;
    if (fm.type && fm.status === "processed") return false;
    return Boolean(
      fm.createdBy === "obsidian-clipper" ||
      fm.created_by === "obsidian-clipper" ||
      looksLikeUrl(fm.source) ||
      looksLikeUrl(fm.url) ||
      looksLikeUrl(fm.URL) ||
      (fm.title && !fm.type)
    );
  }

  sourceConnectedToNotes(file) {
    const notesRoot = this.getRoute("notes");
    const cache = this.app.metadataCache.getFileCache(file);
    const outgoingLinks = cache && Array.isArray(cache.links) ? cache.links : [];
    const hasOutgoingNoteLink = outgoingLinks.some((link) => {
      const destination = this.app.metadataCache.getFirstLinkpathDest(link.link, file.path);
      return destination && isPathInFolder(destination.path, notesRoot);
    });

    if (hasOutgoingNoteLink) return true;

    const resolvedLinks = this.app.metadataCache.resolvedLinks || {};
    return Object.entries(resolvedLinks).some(([sourcePath, targets]) => {
      return isPathInFolder(sourcePath, notesRoot) && targets && targets[file.path];
    });
  }

  async createWorkingNoteFromSource(sourceFile) {
    const workingFolder = this.getRoute("working-note");
    if (!(await this.ensureFolderForAction(workingFolder, "Create Working Note From Source"))) return null;

    const sourceFrontmatter = this.getFrontmatter(sourceFile);
    const sourceLink = obsidianLink(sourceFile);
    const sourceUrl = sourceFrontmatter.url || sourceFrontmatter.URL || "";
    const created = new Date().toISOString();
    const safeTitle = sanitizeFileName(`${sourceFile.basename} - Working Note`);
    const destinationPath = await this.nextAvailablePath(normalizePath(`${workingFolder}/${safeTitle}.md`));

    const fallbackBody = [
      `# ${sourceFile.basename} - Working Note`,
      "",
      `Source: ${sourceLink}`,
      sourceUrl ? `URL: ${sourceUrl}` : "",
      "",
      "## Summary",
      "",
      "## Interesting Points",
      "",
      "## Questions",
      "",
      "## Possible Evergreen Notes",
      "",
      "## Next Step",
      ""
    ].join("\n");

    const body = await this.templateOrFallback("template:working-note", fallbackBody, {
      title: `${sourceFile.basename} - Working Note`,
      source: sourceLink,
      source_url: sourceUrl,
      created
    });

    const content = [
      "---",
      "type: working-note",
      "status: working",
      `created: ${created}`,
      `source: ${quoteYaml(sourceLink)}`,
      `source_title: ${quoteYaml(sourceFile.basename)}`,
      sourceUrl ? `source_url: ${quoteYaml(sourceUrl)}` : "source_url:",
      "tags: []",
      "---",
      "",
      body,
      ""
    ].join("\n");

    const workingFile = await this.app.vault.create(destinationPath, content);
    await this.logAction({
      action: "create-working-note",
      command: "Create Working Note From Source",
      sourcePath: sourceFile.path,
      destinationPath: workingFile.path,
      linksAdded: [sourceLink],
      frontmatterAfter: this.getFrontmatter(workingFile)
    });

    new Notice("Working note created.");
    await this.app.workspace.getLeaf(false).openFile(workingFile);
    return workingFile;
  }

  async promptPromoteWorkingNote(workingFile) {
    const defaultTitle = workingFile.basename.replace(/\s+-\s+Working Note$/i, "");
    const title = await textPromptModal(this.app, {
      title: "Promote To Evergreen",
      label: "Claim-style evergreen title",
      placeholder: "Permanent notes are claims, not summaries",
      defaultValue: defaultTitle
    });

    if (!title) return;
    await this.promoteWorkingNoteToEvergreen(workingFile, title);
  }

  async promoteWorkingNoteToEvergreen(workingFile, title) {
    const evergreenFolder = this.getRoute("evergreen");
    if (!(await this.ensureFolderForAction(evergreenFolder, "Promote Working Note To Evergreen"))) return null;

    const workingFrontmatterBefore = this.getFrontmatter(workingFile);
    const sourceValue = workingFrontmatterBefore.source || "";
    const workingLink = obsidianLink(workingFile);
    const created = new Date().toISOString();
    const safeTitle = sanitizeFileName(title);
    const destinationPath = await this.nextAvailablePath(normalizePath(`${evergreenFolder}/${safeTitle}.md`));

    const fallbackBody = [
      `# ${title}`,
      "",
      "## Claim",
      "",
      "## Context",
      "",
      `Developed from ${workingLink}.`,
      "",
      "## Links",
      "",
      `- ${workingLink}`,
      sourceValue ? `- Source: ${sourceValue}` : "",
      "",
      "## Source Trail",
      "",
      `- Working note: ${workingLink}`,
      sourceValue ? `- Source: ${sourceValue}` : "",
      ""
    ].join("\n");

    const body = await this.templateOrFallback("template:evergreen", fallbackBody, {
      title,
      working_note: workingLink,
      source: sourceValue,
      created
    });

    const content = [
      "---",
      "type: evergreen",
      "status: active",
      `created: ${created}`,
      `working_note: ${quoteYaml(workingLink)}`,
      sourceValue ? `source: ${quoteYaml(sourceValue)}` : "source:",
      "tags:",
      "  - second-brain/evergreen",
      "---",
      "",
      body,
      ""
    ].join("\n");

    const evergreenFile = await this.app.vault.create(destinationPath, content);
    await this.upsertFrontmatter(workingFile, {
      status: "promoted",
      evergreen: obsidianLink(evergreenFile)
    });

    await this.logAction({
      action: "promote",
      command: "Promote Working Note To Evergreen",
      sourcePath: workingFile.path,
      destinationPath: evergreenFile.path,
      linksAdded: [workingLink, sourceValue].filter(Boolean),
      frontmatterBefore: workingFrontmatterBefore,
      frontmatterChanges: { status: "promoted", evergreen: obsidianLink(evergreenFile) },
      frontmatterAfter: this.getFrontmatter(evergreenFile)
    });

    new Notice("Evergreen note created.");
    await this.app.workspace.getLeaf(false).openFile(evergreenFile);
    return evergreenFile;
  }

  async markSourceProcessed(file) {
    const frontmatterBefore = this.getFrontmatter(file);
    await this.upsertFrontmatter(file, { type: "source", status: "processed" });
    await this.logAction({
      action: "update-frontmatter",
      command: "Mark Source Processed",
      sourcePath: file.path,
      destinationPath: file.path,
      frontmatterBefore,
      frontmatterChanges: { type: "source", status: "processed" },
      frontmatterAfter: this.getFrontmatter(file)
    });
    new Notice("Source marked processed.");
  }

  async attachCurrentNoteToProject(file) {
    const project = await chooseProjectModal(this.app, {
      title: "Attach Current Note To Project",
      projects: this.getProjectFolders()
    });
    if (!project) return;

    const moveIntoProject = await confirmModal(this.app, {
      title: "Move Note Into Project Folder?",
      message: `Attach ${file.basename} to ${project.name}. Move it into ${project.path}?`,
      confirmText: "Attach And Move"
    });

    await this.attachNoteToProject(file, project, moveIntoProject);
  }

  async attachNoteToProject(file, projectFolder, moveIntoProject, typeValue = "project-note", statusValue = "active") {
    const sourcePath = file.path;
    const before = this.getFrontmatter(file);
    const homeFile = this.getProjectHomeFile(projectFolder);
    const projectValue = homeFile ? obsidianLink(homeFile) : `[[${projectFolder.name}]]`;
    const changes = {
      type: before.type || typeValue,
      status: before.status || statusValue,
      project: projectValue
    };

    await this.upsertFrontmatter(file, changes);

    let destinationPath = file.path;
    let destinationFile = file;
    if (moveIntoProject && !isPathInFolder(file.path, projectFolder.path)) {
      destinationPath = await this.nextAvailablePath(normalizePath(`${projectFolder.path}/${file.name}`));
      await this.app.fileManager.renameFile(file, destinationPath);
      const refreshed = this.app.vault.getAbstractFileByPath(destinationPath);
      if (refreshed instanceof TFile) destinationFile = refreshed;
    }

    await this.logAction({
      action: moveIntoProject ? "attach-and-route-project" : "attach-project",
      command: "Attach Current Note To Project",
      sourcePath,
      destinationPath,
      frontmatterBefore: before,
      frontmatterChanges: changes,
      frontmatterAfter: this.getFrontmatter(destinationFile)
    });
    new Notice(`Attached to ${projectFolder.name}.`);
    return destinationFile;
  }

  async promoteFleetingToWorkingNote(file) {
    const sourcePath = file.path;
    const before = this.getFrontmatter(file);
    const destination = await this.routeFile(file, "working-note", "", "working-note", "working");
    if (!(destination instanceof TFile)) return null;

    const templateBody = await this.getTemplateBody("template:working-note");
    if (templateBody) {
      await this.appendLineIfMissing(destination, "## Next Step", `\n${templateBody}\n`);
    } else {
      await this.appendSectionsIfMissing(destination, [
        "## Summary",
        "## Interesting Points",
        "## Questions",
        "## Possible Evergreen Notes",
        "## Next Step"
      ]);
    }
    await this.logAction({
      action: "promote-fleeting",
      command: "Promote Fleeting Note To Working Note",
      sourcePath,
      destinationPath: destination.path,
      frontmatterBefore: before,
      frontmatterAfter: this.getFrontmatter(destination)
    });
    new Notice("Fleeting note promoted to working note.");
    await this.app.workspace.getLeaf(false).openFile(destination);
    return destination;
  }

  async promoteFleetingToProjectNote(file) {
    const project = await chooseProjectModal(this.app, {
      title: "Promote Fleeting Note To Project Note",
      projects: this.getProjectFolders()
    });
    if (!project) return null;

    return this.attachNoteToProject(file, project, true, "project-note", "active");
  }

  async promoteFleetingToEvergreenSeed(file) {
    const sourcePath = file.path;
    const title = await textPromptModal(this.app, {
      title: "Promote Fleeting Note To Evergreen Seed",
      label: "Claim-style evergreen title",
      placeholder: "Permanent notes are claims, not summaries",
      defaultValue: file.basename.replace(/^\d{4}-\d{2}-\d{2}\s+\d{4}\s+-\s+/, "")
    });
    if (!title) return null;

    const before = this.getFrontmatter(file);
    const bodyBefore = await this.app.vault.read(file);
    const evergreenFolder = this.getRoute("evergreen");
    if (!(await this.ensureFolderForAction(evergreenFolder, "Promote Fleeting Note To Evergreen Seed"))) return null;

    await this.upsertFrontmatter(file, {
      type: "evergreen",
      status: "seed",
      promoted_from: "fleeting"
    });
    const templateBody = await this.getTemplateBody("template:evergreen");
    if (templateBody) {
      await this.appendLineIfMissing(file, "## Claim", `\n${templateBody}\n`);
    } else {
      await this.appendSectionsIfMissing(file, [
        "## Claim",
        "## Context",
        "## Links",
        "## Source Trail"
      ]);
    }

    const destinationPath = await this.nextAvailablePath(normalizePath(`${evergreenFolder}/${sanitizeFileName(title)}.md`));
    await this.app.fileManager.renameFile(file, destinationPath);
    const destination = this.app.vault.getAbstractFileByPath(destinationPath);
    if (!(destination instanceof TFile)) return null;

    await this.logAction({
      action: "promote-fleeting",
      command: "Promote Fleeting Note To Evergreen Seed",
      sourcePath,
      destinationPath,
      frontmatterBefore: before,
      frontmatterChanges: { type: "evergreen", status: "seed", promoted_from: "fleeting" },
      frontmatterAfter: this.getFrontmatter(destination),
      bodyBefore
    });
    new Notice("Fleeting note promoted to evergreen seed.");
    await this.app.workspace.getLeaf(false).openFile(destination);
    return destination;
  }

  async linkSourceToExistingNote(sourceFile) {
    const targetFile = await chooseMarkdownNoteModal(this.app, {
      title: "Link Source To Existing Note",
      placeholder: "Search working, evergreen, MOC, or project notes...",
      files: this.getLinkTargetCandidates(sourceFile)
    });

    if (!targetFile) return;

    const markProcessed = await confirmModal(this.app, {
      title: "Mark Source Processed?",
      message: `Link ${sourceFile.basename} to ${targetFile.basename} and mark the source as processed?`,
      confirmText: "Link And Mark Processed"
    });

    await this.linkSourceToNote(sourceFile, targetFile, markProcessed);
  }

  getLinkTargetCandidates(sourceFile) {
    const preferredRoots = [
      this.getRoute("working-note"),
      this.getRoute("evergreen"),
      this.getRoute("mocs"),
      this.getRoute("notes"),
      this.getRoute("projects"),
      this.getRoute("areas"),
      this.getRoute("resources")
    ].filter(Boolean);

    return this.app.vault.getMarkdownFiles()
      .filter((file) => file.path !== sourceFile.path)
      .filter((file) => !isPathInFolder(file.path, this.getRoute("sources")))
      .sort((a, b) => {
        const aPreferred = preferredRoots.some((root) => isPathInFolder(a.path, root)) ? 0 : 1;
        const bPreferred = preferredRoots.some((root) => isPathInFolder(b.path, root)) ? 0 : 1;
        if (aPreferred !== bPreferred) return aPreferred - bPreferred;
        return a.path.localeCompare(b.path);
      });
  }

  async linkSourceToNote(sourceFile, targetFile, markProcessed) {
    const sourceBefore = this.getFrontmatter(sourceFile);
    const targetBefore = this.getFrontmatter(targetFile);
    const sourceBodyBefore = await this.app.vault.read(sourceFile);
    const targetBodyBefore = await this.app.vault.read(targetFile);
    const sourceLink = obsidianLink(sourceFile);
    const targetLink = obsidianLink(targetFile);

    await this.appendLineIfMissing(targetFile, sourceLink, [
      "",
      "## Source Trail",
      "",
      `- ${sourceLink}`,
      ""
    ].join("\n"));

    await this.appendLineIfMissing(sourceFile, targetLink, [
      "",
      "## Notes Built From This Source",
      "",
      `- ${targetLink}`,
      ""
    ].join("\n"));

    const sourceChanges = { type: "source" };
    if (markProcessed) sourceChanges.status = "processed";
    await this.upsertFrontmatter(sourceFile, sourceChanges);

    await this.logAction({
      action: "link-source",
      command: "Link Source To Existing Note",
      sourcePath: sourceFile.path,
      destinationPath: targetFile.path,
      linksAdded: [sourceLink, targetLink],
      frontmatterBefore: sourceBefore,
      frontmatterChanges: sourceChanges,
      frontmatterAfter: this.getFrontmatter(sourceFile),
      targetFrontmatterBefore: targetBefore,
      targetFrontmatterAfter: this.getFrontmatter(targetFile),
      bodySnapshotsBefore: {
        [sourceFile.path]: sourceBodyBefore,
        [targetFile.path]: targetBodyBefore
      },
      frontmatterSnapshotsBefore: {
        [sourceFile.path]: sourceBefore,
        [targetFile.path]: targetBefore
      }
    });

    new Notice("Source linked to existing note.");
  }

  async mergeNoteIntoNote(sourceFile, targetFile) {
    if (sourceFile.path === targetFile.path) {
      new Notice("Choose two different notes to merge.");
      return null;
    }

    const confirmed = await confirmModal(this.app, {
      title: "Merge Notes?",
      message: `Append ${sourceFile.basename} into ${targetFile.basename} and mark the source note as merged? No content will be deleted.`,
      confirmText: "Merge Notes"
    });
    if (!confirmed) return null;

    const sourceBefore = this.getFrontmatter(sourceFile);
    const targetBefore = this.getFrontmatter(targetFile);
    const sourceBodyBefore = await this.app.vault.read(sourceFile);
    const targetBodyBefore = await this.app.vault.read(targetFile);
    const sourceLink = obsidianLink(sourceFile);
    const targetLink = obsidianLink(targetFile);
    const sourceBody = stripFrontmatter(sourceBodyBefore).trim();

    const mergedBlock = [
      "",
      `## Merged From ${sourceLink}`,
      "",
      sourceBody || "_No body content._",
      ""
    ].join("\n");
    const separator = targetBodyBefore.endsWith("\n") ? "" : "\n";
    await this.app.vault.modify(targetFile, `${targetBodyBefore}${separator}${mergedBlock}`);
    await this.upsertFrontmatter(sourceFile, {
      status: "merged",
      merged_into: targetLink
    });

    await this.logAction({
      action: "merge-note",
      command: "Merge Note Into Existing Note",
      sourcePath: sourceFile.path,
      destinationPath: targetFile.path,
      linksAdded: [sourceLink, targetLink],
      bodySnapshotsBefore: {
        [sourceFile.path]: sourceBodyBefore,
        [targetFile.path]: targetBodyBefore
      },
      frontmatterSnapshotsBefore: {
        [sourceFile.path]: sourceBefore,
        [targetFile.path]: targetBefore
      },
      frontmatterAfter: this.getFrontmatter(sourceFile),
      targetFrontmatterAfter: this.getFrontmatter(targetFile)
    });

    new Notice("Notes merged.");
    return targetFile;
  }

  async appendLineIfMissing(file, needle, block) {
    const current = await this.app.vault.read(file);
    if (current.includes(needle)) return;
    const separator = current.endsWith("\n") ? "" : "\n";
    await this.app.vault.modify(file, `${current}${separator}${block}`);
  }

  async appendSectionsIfMissing(file, headings) {
    let current = await this.app.vault.read(file);
    const missing = headings.filter((heading) => !current.includes(heading));
    if (!missing.length) return;

    const block = missing.map((heading) => `${heading}\n`).join("\n");
    const separator = current.endsWith("\n") ? "\n" : "\n\n";
    await this.app.vault.modify(file, `${current}${separator}${block}`);
  }

  async moveClipperCaptureToSources(file) {
    return this.routeSourceIntelligently(file);
  }

  async applyMetadataFix(issue) {
    const file = this.app.vault.getAbstractFileByPath(issue.file.path);
    if (!(file instanceof TFile)) {
      new Notice("File not found.");
      return;
    }

    const before = this.getFrontmatter(file);
    const bodyBefore = await this.app.vault.read(file);
    let action = "update-frontmatter";
    let destinationPath = file.path;
    let changes = {};

    if (issue.kind === "missing-type") {
      changes = { type: this.inferTypeForFile(file) };
      await this.upsertFrontmatter(file, changes);
    } else if (issue.kind === "missing-status") {
      changes = { status: this.inferStatusForFile(file) };
      await this.upsertFrontmatter(file, changes);
    } else if (issue.kind === "source-missing-source-type") {
      changes = { source_type: this.inferSourceTypeForFile(file) };
      await this.upsertFrontmatter(file, changes);
    } else if (issue.kind === "working-note-missing-source") {
      changes = { source: "TODO" };
      await this.upsertFrontmatter(file, changes);
    } else if (issue.kind === "evergreen-no-links") {
      await this.appendLineIfMissing(file, "## Links", ["", "## Links", "", "- ", ""].join("\n"));
      action = "append-section";
    } else if (issue.kind === "noncanonical-tags") {
      changes = { tags: normalizeTags(before.tags).map(normalizeTag) };
      await this.upsertFrontmatter(file, changes);
    } else if (issue.kind === "placeholder-tags") {
      changes = { tags: normalizeTags(before.tags).map(normalizeTag).filter((tag) => !isPlaceholderTag(tag) && !isLikelyImportArtifactTag(tag)) };
      await this.upsertFrontmatter(file, changes);
    } else if (issue.kind === "tag-not-in-registry") {
      const registryFile = this.app.vault.getAbstractFileByPath(this.getRoute("tag-registry"));
      if (registryFile instanceof TFile) {
        await this.app.workspace.getLeaf(false).openFile(registryFile);
        return registryFile;
      }
      new Notice("Tag registry file not found.");
      return null;
    } else if (issue.kind === "wrong-folder-working-note") {
      const moved = await this.routeFile(file, "working-note", "", before.type || "working-note", before.status || "active");
      return moved;
    } else if (issue.kind === "wrong-folder-evergreen") {
      const moved = await this.routeFile(file, "evergreen", "", before.type || "evergreen", before.status || "active");
      return moved;
    } else if (issue.kind === "wrong-folder-source") {
      const moved = await this.routeFile(file, "source", "", before.type || "source", before.status || "unprocessed");
      return moved;
    } else if (issue.kind === "old-inbox-note") {
      await this.app.workspace.getLeaf(false).openFile(file);
      return file;
    } else {
      new Notice("No automatic fix available.");
      return null;
    }

    await this.logAction({
      action,
      command: "Metadata Doctor Fix",
      sourcePath: file.path,
      destinationPath,
      frontmatterBefore: before,
      frontmatterChanges: changes,
      frontmatterAfter: this.getFrontmatter(file),
      bodyBefore
    });
    new Notice("Metadata fix applied.");
    return file;
  }

  inferTypeForFile(file) {
    if (this.isSourceFile(file)) return "source";
    if (isPathInFolder(file.path, this.getRoute("working-note"))) return "working-note";
    if (isPathInFolder(file.path, this.getRoute("evergreen"))) return "evergreen";
    if (isPathInFolder(file.path, this.getRoute("mocs"))) return "moc";
    if (isPathInFolder(file.path, this.getRoute("projects"))) return "project-note";
    if (isPathInFolder(file.path, this.getRoute("areas"))) return "area-note";
    if (isPathInFolder(file.path, this.getRoute("resources"))) return "resource";
    if (isPathInFolder(file.path, this.getRoute("inbox"))) return "fleeting";
    return "note";
  }

  inferStatusForFile(file) {
    if (isPathInFolder(file.path, this.getRoute("inbox"))) return "unprocessed";
    if (this.isSourceFile(file)) return "unprocessed";
    if (this.isWorkingNoteFile(file)) return "working";
    return "active";
  }

  inferSourceTypeForFile(file) {
    if (isPathInFolder(file.path, this.getRoute("source:album")) || /album/i.test(file.path)) return "album";
    if (file.path.includes("/Readwise/Books/")) return "book";
    if (file.path.includes("/Readwise/Tweets/")) return "tweet";
    if (file.path.includes("/Readwise/Articles/")) return "article";
    return "article";
  }

  inferSourceRouteKeyForFile(file) {
    const fm = this.getFrontmatter(file);
    const path = file.path.toLowerCase();
    const category = String(fm.category || fm.source_type || "").toLowerCase();
    const url = String(fm.url || fm.URL || fm.source || "").toLowerCase();

    if (path.includes("/readwise/books/") || category.includes("book")) return "source:readwise-book";
    if (path.includes("/readwise/tweets/") || category.includes("tweet")) return "source:readwise-tweet";
    if (path.includes("/readwise/articles/") || category.includes("article")) return "source:readwise-article";
    if (path.includes("/albums/") || category.includes("album") || url.includes("musicbrainz.org") || url.includes("last.fm")) return "source:album";
    return "source:article";
  }

  async routeSourceIntelligently(file) {
    const routeKey = this.inferSourceRouteKeyForFile(file);
    const targetFolder = this.getRoute(routeKey);
    const targetName = sourceFolderRelativeName(this.getRoute("sources"), targetFolder);
    const sourceType = this.inferSourceTypeForFile(file);
    return this.routeFile(file, "source", targetName, "source", this.getFrontmatter(file).status || "unprocessed", { source_type: sourceType });
  }

  async applyRoutingSuggestion(suggestion) {
    const file = this.app.vault.getAbstractFileByPath(suggestion.file.path);
    if (!(file instanceof TFile)) {
      new Notice("Suggested file was not found.");
      return null;
    }

    if (suggestion.targetKind === "source") {
      return this.routeSourceIntelligently(file);
    }

    return this.routeFile(
      file,
      suggestion.targetKind,
      suggestion.targetName || "",
      suggestion.typeValue || defaultTypeFor(suggestion.targetKind),
      suggestion.statusValue || "active"
    );
  }

  async createWeeklyDigest() {
    const data = await this.listDashboardData();
    const now = new Date();
    const date = formatDate(now);
    const folder = this.getRoute("digests");
    if (!(await this.ensureFolderForAction(folder, "Create Weekly Digest"))) return null;

    const path = await this.nextAvailablePath(normalizePath(`${folder}/${date} Weekly Vault Digest.md`));
    const content = [
      "---",
      "type: digest",
      "status: active",
      `created: ${now.toISOString()}`,
      "tags:",
      "  - vault/digest",
      "---",
      "",
      `# Weekly Vault Digest - ${date}`,
      "",
      "## Counts",
      "",
      `- Untriaged fleeting notes: ${data.untriaged.length}`,
      `- Stale captures: ${data.staleCaptures.length}`,
      `- Source queue: ${data.unprocessedSources.length}`,
      `- Metadata issues: ${data.metadataIssues.length}`,
      `- Routing suggestions: ${data.routingSuggestions.length}`,
      `- Possible note collisions: ${data.noteCollisions.length}`,
      `- MOC suggestions: ${data.mocSuggestions.length}`,
      "",
      "## Captures To Decide",
      "",
      markdownLinks(data.untriaged.slice(0, 20).map((row) => row.file)),
      "",
      "## Sources To Process",
      "",
      markdownLinks(data.unprocessedSources.slice(0, 20).map((row) => row.file)),
      "",
      "## Project Attention",
      "",
      markdownProjectSummaries(await this.getProjectSummaries()),
      "",
      "## Routing Suggestions",
      "",
      data.routingSuggestions.slice(0, 20).map((suggestion) => `- ${obsidianLink(suggestion.file)} -> ${suggestion.targetKind}${suggestion.targetName ? `/${suggestion.targetName}` : ""}: ${suggestion.reason}`).join("\n") || "- None",
      "",
      "## Possible Note Collisions",
      "",
      data.noteCollisions.slice(0, 20).map((collision) => `- ${obsidianLink(collision.file)} may overlap with ${obsidianLink(collision.otherFile)} (${collision.score}%)`).join("\n") || "- None",
      ""
    ].join("\n");

    const file = await this.app.vault.create(path, content);
    await this.logAction({
      action: "create-digest",
      command: "Create Weekly Digest",
      destinationPath: file.path,
      frontmatterAfter: this.getFrontmatter(file)
    });
    new Notice("Weekly digest created.");
    return file;
  }

  openClipperHandoff() {
    const commandIds = [
      "obsidian-clipper:copy-bookmarklet-address",
      "copy-bookmarklet-address"
    ];
    const commands = this.app.commands && this.app.commands.commands ? this.app.commands.commands : {};
    const commandId = commandIds.find((id) => commands[id]);

    if (!commandId) {
      new Notice("Obsidian Clipper command not found. Make sure the Clipper plugin is enabled.");
      return;
    }

    this.app.commands.executeCommandById(commandId);
  }

  async routeFile(file, targetKind, targetName, typeValue, statusValue, extraFrontmatter = {}) {
    const sourcePath = file.path;
    const frontmatterBefore = this.getFrontmatter(file);
    const targetFolder = this.getTargetFolder(targetKind, targetName);
    if (!(await this.ensureFolderForAction(targetFolder, "Route Current Note"))) return null;

    const nextPath = await this.nextAvailablePath(normalizePath(`${targetFolder}/${file.name}`));
    const frontmatterChanges = {
      type: typeValue,
      status: statusValue,
      project: targetKind === "project" ? targetName : undefined,
      area: targetKind === "area" ? targetName : undefined,
      ...extraFrontmatter
    };
    await this.upsertFrontmatter(file, frontmatterChanges);

    const refreshed = this.app.vault.getAbstractFileByPath(file.path);
    if (refreshed instanceof TFile && refreshed.path !== nextPath) {
      await this.app.fileManager.renameFile(refreshed, nextPath);
    }

    const destinationFile = this.app.vault.getAbstractFileByPath(nextPath);
    await this.logAction({
      action: "route",
      command: "Route Current Note",
      sourcePath,
      destinationPath: nextPath,
      frontmatterBefore,
      frontmatterChanges,
      frontmatterAfter: destinationFile instanceof TFile ? this.getFrontmatter(destinationFile) : {}
    });
    new Notice(`Routed to ${targetFolder}.`);
    return destinationFile instanceof TFile ? destinationFile : null;
  }

  async markFileProcessed(file, typeValue = "note") {
    const frontmatterBefore = this.getFrontmatter(file);
    await this.upsertFrontmatter(file, {
      type: typeValue,
      status: "processed"
    });
    await this.logAction({
      action: "update-frontmatter",
      command: "Mark File Processed",
      sourcePath: file.path,
      destinationPath: file.path,
      frontmatterBefore,
      frontmatterChanges: { type: typeValue, status: "processed" },
      frontmatterAfter: this.getFrontmatter(file)
    });
    new Notice("Marked as processed.");
  }

  getTargetFolder(targetKind, targetName) {
    const cleanName = targetName ? sanitizePathSegment(targetName) : "";
    if (targetKind === "project") return cleanName ? `${this.getRoute("projects")}/${cleanName}` : this.getRoute("projects");
    if (targetKind === "area") return cleanName ? `${this.getRoute("areas")}/${cleanName}` : this.getRoute("areas");
    if (targetKind === "resource") return cleanName ? `${this.getRoute("resources")}/${cleanName}` : this.getRoute("resources");
    if (targetKind === "source") return cleanName ? `${this.getRoute("sources")}/${cleanName}` : this.getRoute("sources");
    if (targetKind === "working-note") return this.getRoute("working-note");
    if (targetKind === "evergreen") return this.getRoute("evergreen");
    if (targetKind === "archive") return this.getRoute("archive");
    return this.getRoute("fleeting");
  }

  async upsertFrontmatter(file, updates) {
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      for (const [key, value] of Object.entries(updates)) {
        if (value !== undefined && value !== "") {
          frontmatter[key] = value;
        }
      }
      frontmatter.updated = new Date().toISOString();
    });
  }

  async replaceFrontmatter(file, replacement) {
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      for (const key of Object.keys(frontmatter)) {
        delete frontmatter[key];
      }
      Object.assign(frontmatter, replacement || {});
    });
  }
};

class DailyDashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() {
    return VIEW_TYPE_DAILY_DASHBOARD;
  }

  getDisplayText() {
    return "Daily Vault Dashboard";
  }

  getIcon() {
    return "layout-dashboard";
  }

  async onOpen() {
    await this.refresh();
  }

  async refresh() {
    const container = this.containerEl.children[1];
    container.empty();
    container.addClass("dvd-view");

    const data = await this.plugin.listDashboardData();

    const header = container.createDiv("dvd-header");
    header.createEl("div", { cls: "dvd-kicker", text: "Daily Vault Dashboard" });
    header.createEl("h1", { text: "Keep the vault moving." });
    header.createEl("p", {
      text: "Capture fast, triage deliberately, and route notes before they sprawl."
    });

    const actions = container.createDiv("dvd-actions");
    this.createButton(actions, "Quick Capture", () => new QuickCaptureModal(this.app, this.plugin).open(), true);
    this.createButton(actions, "Daily Review", () => new DailyReviewModal(this.app, this.plugin).open(), true);
    this.createButton(actions, "Source Queue", () => new SourcePipelineModal(this.app, this.plugin).open());
    this.createButton(actions, "Clipper Captures", () => new ClipperCapturesModal(this.app, this.plugin).open());
    this.createButton(actions, "Metadata Doctor", () => new MetadataDoctorModal(this.app, this.plugin).open());
    this.createButton(actions, "Project Cockpit", () => new ProjectCockpitModal(this.app, this.plugin).open());
    this.createButton(actions, "MOC Suggestions", () => new MocSuggestionsModal(this.app, this.plugin).open());
    this.createButton(actions, "Route Suggestions", () => new RoutingSuggestionsModal(this.app, this.plugin).open());
    this.createButton(actions, "Collisions", () => new NoteCollisionsModal(this.app, this.plugin).open());
    this.createButton(actions, "Weekly Digest", async () => {
      const file = await this.plugin.createWeeklyDigest();
      if (file) await this.app.workspace.getLeaf(false).openFile(file);
    });
    this.createButton(actions, "Clipper Handoff", () => this.plugin.openClipperHandoff());
    this.createButton(actions, "Actions", () => new ActionLogModal(this.app, this.plugin).open());
    this.createButton(actions, "Undo Route", () => this.plugin.undoLastRoute());
    this.createButton(actions, "Refresh", () => this.refresh());

    const stats = container.createDiv("dvd-stats");
    this.createStat(stats, "Untriaged", data.untriaged.length);
    this.createStat(stats, "Stale Captures", data.staleCaptures.length);
    this.createStat(stats, "Inbox", data.inbox.length);
    this.createStat(stats, "Created Today", data.createdToday.length);
    this.createStat(stats, "Source Queue", data.unprocessedSources.length);
    this.createStat(stats, "Metadata Issues", data.metadataIssues.length);
    this.createStat(stats, "Route Ideas", data.routingSuggestions.length);
    this.createStat(stats, "Collisions", data.noteCollisions.length);
    this.createStat(stats, "MOC Suggestions", data.mocSuggestions.length);

    this.renderDailyReviewPanel(container, data.dailyReviewItems);

    const grid = container.createDiv("dvd-grid");
    this.renderSection(grid, "Untriaged Fleeting Notes", data.untriaged.slice(0, 8), "triage");
    this.renderSection(grid, "Stale Captures", data.staleCaptures.slice(0, 8), "triage");
    this.renderSection(grid, "New Clipper Captures", data.clipperCaptures.slice(0, 8), "clipper");
    this.renderSection(grid, "Unprocessed / Unconnected Sources", data.unprocessedSources.slice(0, 8), "source");
    this.renderRoutingSuggestionSection(grid, "Where Should This Go?", data.routingSuggestions.slice(0, 8));
    this.renderCollisionSection(grid, "Possible Note Collisions", data.noteCollisions.slice(0, 8));
    this.renderSection(grid, "Recent Notes", data.recent, false);
    this.renderIssueSection(grid, "Metadata Doctor", data.metadataIssues.slice(0, 8));
    this.renderMocSuggestionSection(grid, "MOC Suggestions", data.mocSuggestions.slice(0, 8));
    this.renderSection(grid, "Project Home", data.projects.slice(0, 8), false);
  }

  createButton(parent, label, callback, primary = false) {
    const button = parent.createEl("button", {
      cls: primary ? "mod-cta dvd-button" : "dvd-button",
      text: label
    });
    button.addEventListener("click", callback);
    return button;
  }

  createStat(parent, label, value) {
    const card = parent.createDiv("dvd-stat");
    card.createEl("div", { cls: "dvd-stat-value", text: String(value) });
    card.createEl("div", { cls: "dvd-stat-label", text: label });
  }

  renderDailyReviewPanel(parent, items) {
    const section = parent.createDiv("dvd-section dvd-review-panel");
    const header = section.createDiv("dvd-section-header");
    header.createEl("h2", { text: "Daily Review" });
    const open = header.createEl("button", { cls: "dvd-small-button", text: "Review All" });
    open.addEventListener("click", () => new DailyReviewModal(this.app, this.plugin).open());

    if (!items.length) {
      section.createEl("p", { cls: "dvd-empty", text: "Nothing urgent. The vault is behaving itself today." });
      return;
    }

    const list = section.createDiv("dvd-review-list");
    for (const item of items.slice(0, 6)) {
      const row = list.createDiv("dvd-review-item");
      row.createEl("span", { cls: `dvd-review-label dvd-review-${item.kind}`, text: item.label });
      const link = row.createEl("a", { text: item.file.basename });
      link.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(item.file);
      });
      row.createEl("span", { cls: "dvd-list-meta", text: item.message });
    }
  }

  renderSection(parent, title, rows, mode) {
    const section = parent.createDiv("dvd-section");
    section.createEl("h2", { text: title });

    if (!rows.length) {
      section.createEl("p", { cls: "dvd-empty", text: "Nothing here right now." });
      return;
    }

    const list = section.createDiv("dvd-list");
    for (const row of rows) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: row.file.basename });
      link.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(row.file);
      });
      main.createEl("div", {
        cls: "dvd-list-meta",
        text: `${row.file.path} - ${formatDateTime(new Date(row.stat.mtime))}`
      });

      if (mode) {
        const actions = item.createDiv("dvd-row-actions");
        const route = actions.createEl("button", { cls: "dvd-small-button", text: "Route" });
        route.addEventListener("click", () => new RouteNoteModal(this.app, this.plugin, row.file, () => this.refresh()).open());

        if (mode === "triage") {
          const done = actions.createEl("button", { cls: "dvd-small-button", text: "Done" });
          done.addEventListener("click", async () => {
            await this.plugin.markFileProcessed(row.file);
            await this.refresh();
          });

          const archive = actions.createEl("button", { cls: "dvd-small-button", text: "Archive" });
          archive.addEventListener("click", async () => {
            await this.plugin.routeFile(row.file, "archive", "", "archived", "archived");
            await this.refresh();
          });

          const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
          working.addEventListener("click", async () => {
            await this.plugin.promoteFleetingToWorkingNote(row.file);
            await this.refresh();
          });

          const project = actions.createEl("button", { cls: "dvd-small-button", text: "Project" });
          project.addEventListener("click", async () => {
            await this.plugin.promoteFleetingToProjectNote(row.file);
            await this.refresh();
          });

          const evergreen = actions.createEl("button", { cls: "dvd-small-button", text: "Evergreen" });
          evergreen.addEventListener("click", async () => {
            await this.plugin.promoteFleetingToEvergreenSeed(row.file);
            await this.refresh();
          });
        }

        if (mode === "source") {
          const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
          working.addEventListener("click", async () => {
            await this.plugin.createWorkingNoteFromSource(row.file);
            await this.refresh();
          });

          const processed = actions.createEl("button", { cls: "dvd-small-button", text: "Processed" });
          processed.addEventListener("click", async () => {
            await this.plugin.markSourceProcessed(row.file);
            await this.refresh();
          });

          const linkExisting = actions.createEl("button", { cls: "dvd-small-button", text: "Link" });
          linkExisting.addEventListener("click", async () => {
            await this.plugin.linkSourceToExistingNote(row.file);
            await this.refresh();
          });

          const smartRoute = actions.createEl("button", { cls: "dvd-small-button", text: "Smart Route" });
          smartRoute.addEventListener("click", async () => {
            await this.plugin.routeSourceIntelligently(row.file);
            await this.refresh();
          });
        }

        if (mode === "clipper") {
          const toSources = actions.createEl("button", { cls: "dvd-small-button", text: "To Sources" });
          toSources.addEventListener("click", async () => {
            await this.plugin.moveClipperCaptureToSources(row.file);
            await this.refresh();
          });

          const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
          working.addEventListener("click", async () => {
            const sourceFile = this.plugin.isSourceFile(row.file) ? row.file : await this.plugin.moveClipperCaptureToSources(row.file);
            if (sourceFile instanceof TFile) await this.plugin.createWorkingNoteFromSource(sourceFile);
            await this.refresh();
          });
        }
      }
    }
  }

  renderIssueSection(parent, title, issues) {
    const section = parent.createDiv("dvd-section");
    section.createEl("h2", { text: title });

    if (!issues.length) {
      section.createEl("p", { cls: "dvd-empty", text: "Nothing here right now." });
      return;
    }

    const list = section.createDiv("dvd-list");
    for (const issue of issues) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: issue.file.basename });
      link.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(issue.file);
      });
      main.createEl("div", { cls: "dvd-list-meta", text: `${issue.message} - ${issue.file.path}` });

      const actions = item.createDiv("dvd-row-actions");
      const fix = actions.createEl("button", { cls: "dvd-small-button", text: issue.fixLabel || "Fix" });
      fix.addEventListener("click", async () => {
        await this.plugin.applyMetadataFix(issue);
        await this.refresh();
      });
    }
  }

  renderRoutingSuggestionSection(parent, title, suggestions) {
    const section = parent.createDiv("dvd-section");
    section.createEl("h2", { text: title });

    if (!suggestions.length) {
      section.createEl("p", { cls: "dvd-empty", text: "No routing suggestions right now." });
      return;
    }

    const list = section.createDiv("dvd-list");
    for (const suggestion of suggestions) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: suggestion.file.basename });
      link.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(suggestion.file);
      });
      main.createEl("div", { cls: "dvd-list-meta", text: suggestion.message });
      main.createEl("div", { cls: "dvd-list-meta", text: suggestion.file.path });

      const actions = item.createDiv("dvd-row-actions");
      const apply = actions.createEl("button", { cls: "dvd-small-button", text: "Apply" });
      apply.addEventListener("click", async () => {
        await this.plugin.applyRoutingSuggestion(suggestion);
        await this.refresh();
      });
      const choose = actions.createEl("button", { cls: "dvd-small-button", text: "Route" });
      choose.addEventListener("click", () => new RouteNoteModal(this.app, this.plugin, suggestion.file, () => this.refresh()).open());
    }
  }

  renderCollisionSection(parent, title, collisions) {
    const section = parent.createDiv("dvd-section");
    section.createEl("h2", { text: title });

    if (!collisions.length) {
      section.createEl("p", { cls: "dvd-empty", text: "No likely duplicates found." });
      return;
    }

    const list = section.createDiv("dvd-list");
    for (const collision of collisions) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: collision.file.basename });
      link.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(collision.file);
      });
      main.createEl("div", { cls: "dvd-list-meta", text: collision.message });
      main.createEl("div", { cls: "dvd-list-meta", text: collision.otherFile.path });

      const actions = item.createDiv("dvd-row-actions");
      const openFirst = actions.createEl("button", { cls: "dvd-small-button", text: "Open" });
      openFirst.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(collision.file);
      });
      const openOther = actions.createEl("button", { cls: "dvd-small-button", text: "Compare" });
      openOther.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(collision.otherFile);
      });
      const merge = actions.createEl("button", { cls: "dvd-small-button", text: "Merge" });
      merge.addEventListener("click", async () => {
        await this.plugin.mergeNoteIntoNote(collision.file, collision.otherFile);
        await this.refresh();
      });
    }
  }

  renderMocSuggestionSection(parent, title, suggestions) {
    const section = parent.createDiv("dvd-section");
    section.createEl("h2", { text: title });

    if (!suggestions.length) {
      section.createEl("p", { cls: "dvd-empty", text: "Nothing here right now." });
      return;
    }

    const list = section.createDiv("dvd-list");
    for (const suggestion of suggestions) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: suggestion.file.basename });
      link.addEventListener("click", async () => {
        await this.app.workspace.getLeaf(false).openFile(suggestion.file);
      });
      main.createEl("div", { cls: "dvd-list-meta", text: suggestion.message });

      const actions = item.createDiv("dvd-row-actions");
      if (suggestion.targetMoc) {
        const add = actions.createEl("button", { cls: "dvd-small-button", text: "Add" });
        add.addEventListener("click", async () => {
          await this.plugin.addSuggestionToMoc(suggestion, suggestion.targetMoc);
          await this.refresh();
        });
      } else if (suggestion.kind === "evergreen-unlinked") {
        const choose = actions.createEl("button", { cls: "dvd-small-button", text: "Choose MOC" });
        choose.addEventListener("click", async () => {
          await this.plugin.addSuggestionToChosenMoc(suggestion);
          await this.refresh();
        });
      }
    }
  }
}

class QuickCaptureModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Quick Capture Fleeting Note" });

    let title = "";
    let project = "";
    let area = "";
    let intent = "thought";
    let bodyInput;
    const projects = this.plugin.getRoutingChoices("project");
    const areas = this.plugin.getRoutingChoices("area");

    new Setting(contentEl)
      .setName("Optional title")
      .addText((text) => text
        .setPlaceholder("A short handle for this thought")
        .onChange((value) => {
          title = value;
          renderCollisions();
        }));

    new Setting(contentEl)
      .setName("Capture intent")
      .setDesc("Used later for triage and promotion decisions.")
      .addDropdown((dropdown) => {
        for (const [key, config] of Object.entries(CAPTURE_INTENTS)) {
          dropdown.addOption(key, config.label);
        }
        dropdown.setValue(intent);
        dropdown.onChange((value) => {
          intent = value;
          if (bodyInput) bodyInput.setAttr("placeholder", CAPTURE_INTENTS[intent].prompt);
        });
      });

    bodyInput = contentEl.createEl("textarea", {
      cls: "dvd-capture-box",
      attr: { placeholder: CAPTURE_INTENTS[intent].prompt }
    });
    const collisionsEl = contentEl.createDiv("dvd-collision-hint");
    const renderCollisions = () => {
      collisionsEl.empty();
      const collisionTitle = title || firstMeaningfulLine(bodyInput.value || "");
      const matches = this.plugin.getPotentialCollisionsForTitle(collisionTitle, 3);
      if (!matches.length) return;

      collisionsEl.createEl("strong", { text: "Possible existing notes" });
      for (const match of matches) {
        const link = collisionsEl.createEl("a", { text: `${match.file.basename} (${Math.round(match.score * 100)}%)` });
        link.addEventListener("click", async () => {
          await this.app.workspace.getLeaf(false).openFile(match.file);
        });
      }
    };
    bodyInput.addEventListener("input", renderCollisions);
    bodyInput.focus();

    new Setting(contentEl)
      .setName("Project")
      .setDesc("Optional. Leave blank when this is not ready to belong anywhere.")
      .addDropdown((dropdown) => {
        dropdown.addOption("", "No project");
        for (const name of projects) dropdown.addOption(name, name);
        dropdown.onChange((value) => { project = value; });
      })
      .addText((text) => text
        .setPlaceholder("Or type a new project")
        .onChange((value) => {
          if (value.trim()) project = value.trim();
        }));

    new Setting(contentEl)
      .setName("Area")
      .setDesc("Optional.")
      .addDropdown((dropdown) => {
        dropdown.addOption("", "No area");
        for (const name of areas) dropdown.addOption(name, name);
        dropdown.onChange((value) => { area = value; });
      })
      .addText((text) => text
        .setPlaceholder("Or type a new area")
        .onChange((value) => {
          if (value.trim()) area = value.trim();
        }));

    const buttons = contentEl.createDiv("dvd-modal-actions");
    const save = buttons.createEl("button", { cls: "mod-cta", text: "Save Fleeting Note" });
    save.addEventListener("click", async () => {
      const body = bodyInput.value.trim();
      if (!body) {
        new Notice("Write something first.");
        return;
      }
      const file = await this.plugin.createFleetingNote({ title, body, project, area, intent });
      if (!file) return;
      this.close();
      await this.app.workspace.getLeaf(false).openFile(file);
    });

    const cancel = buttons.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.close());
  }
}

class RouteNoteModal extends Modal {
  constructor(app, plugin, file, onRouted) {
    super(app);
    this.plugin = plugin;
    this.file = file;
    this.onRouted = onRouted;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Route Current Note" });
    contentEl.createEl("p", { text: this.file.path });

    let targetKind = "project";
    let targetName = "";
    let typeValue = "";
    let statusValue = "active";
    let customTarget = "";

    new Setting(contentEl)
      .setName("Destination")
      .addDropdown((dropdown) => dropdown
        .addOption("project", "Project")
        .addOption("area", "Area")
        .addOption("resource", "Resource")
        .addOption("source", "Source")
        .addOption("working-note", "Working Note")
        .addOption("archive", "Archive")
        .setValue(targetKind)
        .onChange((value) => {
          targetKind = value;
          targetName = "";
          customTarget = "";
          renderTargetControls();
        }));

    const targetContainer = contentEl.createDiv();
    const renderTargetControls = () => {
      targetContainer.empty();
      if (!["project", "area", "resource", "source"].includes(targetKind)) return;

      const choices = this.plugin.getRoutingChoices(targetKind);
      new Setting(targetContainer)
        .setName(`${capitalize(targetKind)} folder`)
        .setDesc("Choose an existing folder, or type a new one.")
        .addDropdown((dropdown) => {
          dropdown.addOption("", `No ${targetKind}`);
          for (const name of choices) dropdown.addOption(name, name);
          dropdown.onChange((value) => {
            targetName = value;
          });
        })
        .addText((text) => text
          .setPlaceholder(`New ${targetKind} name`)
          .onChange((value) => {
            customTarget = value.trim();
          }));
    };
    renderTargetControls();

    new Setting(contentEl)
      .setName("Type")
      .setDesc("Examples: project, source, resource, note, research.")
      .addText((text) => text
        .setPlaceholder("note")
        .onChange((value) => { typeValue = value; }));

    new Setting(contentEl)
      .setName("Status")
      .addText((text) => text
        .setValue(statusValue)
        .onChange((value) => { statusValue = value; }));

    const buttons = contentEl.createDiv("dvd-modal-actions");
    const route = buttons.createEl("button", { cls: "mod-cta", text: "Route Note" });
    route.addEventListener("click", async () => {
      await this.plugin.routeFile(this.file, targetKind, customTarget || targetName, typeValue || defaultTypeFor(targetKind), statusValue);
      this.close();
      if (this.onRouted) await this.onRouted();
    });

    const cancel = buttons.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.close());
  }
}

class DailyReviewModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Daily Review" });

    const data = await this.plugin.listDashboardData();
    const items = data.dailyReviewItems;
    if (!items.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "Nothing needs review right now." });
      return;
    }

    const list = contentEl.createDiv("dvd-list");
    for (const item of items) {
      const row = item.row;
      const card = list.createDiv("dvd-list-item");
      const main = card.createDiv("dvd-list-main");
      main.createEl("div", { cls: `dvd-review-label dvd-review-${item.kind}`, text: item.label });
      const link = main.createEl("a", { text: item.file.basename });
      link.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(item.file);
      });
      main.createEl("div", { cls: "dvd-list-meta", text: item.message });
      main.createEl("div", { cls: "dvd-list-meta", text: item.file.path });

      const actions = card.createDiv("dvd-row-actions");
      if (item.kind === "collision") {
        const open = actions.createEl("button", { cls: "dvd-small-button", text: "Open" });
        open.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(item.collision.file);
        });
        const compare = actions.createEl("button", { cls: "dvd-small-button", text: "Compare" });
        compare.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(item.collision.otherFile);
        });
        const merge = actions.createEl("button", { cls: "dvd-small-button", text: "Merge" });
        merge.addEventListener("click", async () => {
          await this.plugin.mergeNoteIntoNote(item.collision.file, item.collision.otherFile);
          await this.onOpen();
        });
        continue;
      }

      const route = actions.createEl("button", { cls: "dvd-small-button", text: "Route" });
      route.addEventListener("click", () => new RouteNoteModal(this.app, this.plugin, item.file, () => this.onOpen()).open());

      if (row && this.plugin.isFleetingFile(row.file)) {
        const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
        working.addEventListener("click", async () => {
          await this.plugin.promoteFleetingToWorkingNote(row.file);
          await this.onOpen();
        });

        const project = actions.createEl("button", { cls: "dvd-small-button", text: "Project" });
        project.addEventListener("click", async () => {
          await this.plugin.promoteFleetingToProjectNote(row.file);
          await this.onOpen();
        });

        const archive = actions.createEl("button", { cls: "dvd-small-button", text: "Archive" });
        archive.addEventListener("click", async () => {
          await this.plugin.routeFile(row.file, "archive", "", "archived", "archived");
          await this.onOpen();
        });
      }

      if (row && this.plugin.isSourceFile(row.file)) {
        const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
        working.addEventListener("click", async () => {
          await this.plugin.createWorkingNoteFromSource(row.file);
          this.close();
        });

        const linkExisting = actions.createEl("button", { cls: "dvd-small-button", text: "Link" });
        linkExisting.addEventListener("click", async () => {
          await this.plugin.linkSourceToExistingNote(row.file);
          await this.onOpen();
        });

        const processed = actions.createEl("button", { cls: "dvd-small-button", text: "Processed" });
        processed.addEventListener("click", async () => {
          await this.plugin.markSourceProcessed(row.file);
          await this.onOpen();
        });
      }
    }
  }
}

class SourcePipelineModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Unprocessed / Unconnected Sources" });

    const data = await this.plugin.listDashboardData();
    const rows = data.unprocessedSources.slice(0, 50);

    if (!rows.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No source notes need attention right now." });
      return;
    }

    const list = contentEl.createDiv("dvd-list");
    for (const row of rows) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: row.file.basename });
      link.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(row.file);
      });

      const status = row.fm.status ? `status: ${row.fm.status}` : "missing status";
      const connected = this.plugin.sourceConnectedToNotes(row.file) ? "connected" : "not connected to notes";
      main.createEl("div", { cls: "dvd-list-meta", text: `${row.file.path} - ${status} - ${connected}` });

      const actions = item.createDiv("dvd-row-actions");
      const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
      working.addEventListener("click", async () => {
        await this.plugin.createWorkingNoteFromSource(row.file);
        this.close();
      });

      const processed = actions.createEl("button", { cls: "dvd-small-button", text: "Processed" });
      processed.addEventListener("click", async () => {
        await this.plugin.markSourceProcessed(row.file);
        await this.onOpen();
      });

      const linkExisting = actions.createEl("button", { cls: "dvd-small-button", text: "Link" });
      linkExisting.addEventListener("click", async () => {
        await this.plugin.linkSourceToExistingNote(row.file);
        await this.onOpen();
      });

      const smartRoute = actions.createEl("button", { cls: "dvd-small-button", text: "Smart Route" });
      smartRoute.addEventListener("click", async () => {
        await this.plugin.routeSourceIntelligently(row.file);
        await this.onOpen();
      });
    }
  }
}

class ClipperCapturesModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "New Clipper Captures" });

    const data = await this.plugin.listDashboardData();
    const rows = data.clipperCaptures.slice(0, 50);

    if (!rows.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No new Clipper-style captures found." });
      return;
    }

    const list = contentEl.createDiv("dvd-list");
    for (const row of rows) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: row.file.basename });
      link.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(row.file);
      });
      const source = row.fm.source || row.fm.url || row.fm.URL || "no URL metadata";
      main.createEl("div", { cls: "dvd-list-meta", text: `${row.file.path} - ${source}` });

      const actions = item.createDiv("dvd-row-actions");
      const toSources = actions.createEl("button", { cls: "dvd-small-button", text: "To Sources" });
      toSources.addEventListener("click", async () => {
        await this.plugin.moveClipperCaptureToSources(row.file);
        await this.onOpen();
      });

      const working = actions.createEl("button", { cls: "dvd-small-button", text: "Working" });
      working.addEventListener("click", async () => {
        const sourceFile = this.plugin.isSourceFile(row.file) ? row.file : await this.plugin.moveClipperCaptureToSources(row.file);
        if (sourceFile instanceof TFile) await this.plugin.createWorkingNoteFromSource(sourceFile);
        this.close();
      });

      const route = actions.createEl("button", { cls: "dvd-small-button", text: "Route" });
      route.addEventListener("click", () => new RouteNoteModal(this.app, this.plugin, row.file, () => this.onOpen()).open());
    }
  }
}

class MetadataDoctorModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Metadata Doctor" });

    const data = await this.plugin.listDashboardData();
    const issues = data.metadataIssues.slice(0, 100);

    if (!issues.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No metadata issues found." });
      return;
    }

    const grouped = groupBy(issues, (issue) => issue.kind);
    for (const [kind, group] of Object.entries(grouped)) {
      contentEl.createEl("h3", { text: `${metadataIssueLabel(kind)} (${group.length})` });
      const list = contentEl.createDiv("dvd-list");
      for (const issue of group.slice(0, 25)) {
        const item = list.createDiv("dvd-list-item");
        const main = item.createDiv("dvd-list-main");
        const link = main.createEl("a", { text: issue.file.basename });
        link.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(issue.file);
        });
        main.createEl("div", { cls: "dvd-list-meta", text: issue.file.path });
        main.createEl("div", { cls: "dvd-list-meta", text: issue.message });

        const actions = item.createDiv("dvd-row-actions");
        const fix = actions.createEl("button", { cls: "dvd-small-button", text: issue.fixLabel || "Fix" });
        fix.addEventListener("click", async () => {
          await this.plugin.applyMetadataFix(issue);
          await this.onOpen();
        });
      }
    }
  }
}

class ProjectCockpitModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Project Cockpit" });

    const summaries = await this.plugin.getProjectSummaries();
    if (!summaries.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No project folders found." });
      return;
    }

    const activeFile = this.plugin.getActiveMarkdownFile();
    const list = contentEl.createDiv("dvd-list");
    for (const summary of summaries) {
      const item = list.createDiv("dvd-project-card");
      const header = item.createDiv("dvd-project-header");
      header.createEl("h3", { text: summary.folder.name });
      header.createEl("span", { cls: attentionClass(summary.attentionScore), text: `attention ${summary.attentionScore}` });
      if (summary.stalled) header.createEl("span", { cls: "dvd-pill", text: "stalled" });

      item.createEl("div", {
        cls: "dvd-list-meta",
        text: `status: ${summary.status} - notes: ${summary.noteCount} - open tasks: ${summary.openTaskCount} - related sources: ${summary.relatedSourceCount} - open sources: ${summary.openSourceCount}`
      });
      item.createEl("div", {
        cls: "dvd-list-meta",
        text: `attention: ${summary.attentionReasons.join("; ")}`
      });
      item.createEl("div", {
        cls: "dvd-list-meta",
        text: `last touched: ${summary.latestMtime ? formatDateTime(new Date(summary.latestMtime)) : "unknown"}`
      });
      if (summary.nextAction) {
        item.createEl("div", { cls: "dvd-next-action", text: `Next: ${summary.nextAction}` });
      }

      if (summary.recentNotes.length) {
        const recent = item.createDiv("dvd-project-recent");
        recent.createEl("strong", { text: "Recent" });
        for (const file of summary.recentNotes) {
          const link = recent.createEl("a", { text: file.basename });
          link.addEventListener("click", async () => {
            this.close();
            await this.app.workspace.getLeaf(false).openFile(file);
          });
        }
      }

      const actions = item.createDiv("dvd-row-actions");
      if (summary.homeFile) {
        const openHome = actions.createEl("button", { cls: "dvd-small-button", text: "Open Home" });
        openHome.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(summary.homeFile);
        });
      }

      const openFolder = actions.createEl("button", { cls: "dvd-small-button", text: "Reveal Folder" });
      openFolder.addEventListener("click", () => {
        this.app.workspace.trigger("reveal-in-folder", summary.folder);
      });

      if (activeFile && !isPathInFolder(activeFile.path, summary.folder.path)) {
        const attach = actions.createEl("button", { cls: "dvd-small-button", text: "Attach Active" });
        attach.addEventListener("click", async () => {
          const moveIntoProject = await confirmModal(this.app, {
            title: "Move Note Into Project Folder?",
            message: `Attach ${activeFile.basename} to ${summary.folder.name}. Move it into ${summary.folder.path}?`,
            confirmText: "Attach And Move"
          });
          await this.plugin.attachNoteToProject(activeFile, summary.folder, moveIntoProject);
          await this.onOpen();
        });
      }
    }
  }
}

class MocSuggestionsModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "MOC Suggestions" });

    const data = await this.plugin.listDashboardData();
    const suggestions = data.mocSuggestions.slice(0, 120);
    if (!suggestions.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No MOC suggestions right now." });
      return;
    }

    const grouped = groupBy(suggestions, (suggestion) => suggestion.kind);
    for (const [kind, group] of Object.entries(grouped)) {
      contentEl.createEl("h3", { text: `${mocSuggestionLabel(kind)} (${group.length})` });
      const list = contentEl.createDiv("dvd-list");
      for (const suggestion of group.slice(0, 40)) {
        const item = list.createDiv("dvd-list-item");
        const main = item.createDiv("dvd-list-main");
        const link = main.createEl("a", { text: suggestion.file.basename });
        link.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(suggestion.file);
        });
        main.createEl("div", { cls: "dvd-list-meta", text: suggestion.message });
        if (suggestion.targetMoc) {
          main.createEl("div", { cls: "dvd-list-meta", text: `target: ${suggestion.targetMoc.path}` });
        }

        const actions = item.createDiv("dvd-row-actions");
        if (suggestion.targetMoc) {
          const add = actions.createEl("button", { cls: "dvd-small-button", text: "Add" });
          add.addEventListener("click", async () => {
            await this.plugin.addSuggestionToMoc(suggestion, suggestion.targetMoc);
            await this.onOpen();
          });
        } else if (suggestion.kind === "evergreen-unlinked") {
          const choose = actions.createEl("button", { cls: "dvd-small-button", text: "Choose MOC" });
          choose.addEventListener("click", async () => {
            await this.plugin.addSuggestionToChosenMoc(suggestion);
            await this.onOpen();
          });
        }

        const open = actions.createEl("button", { cls: "dvd-small-button", text: "Open" });
        open.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(suggestion.file);
        });
      }
    }
  }
}

class RoutingSuggestionsModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Where Should This Go?" });

    const data = await this.plugin.listDashboardData();
    const suggestions = data.routingSuggestions.slice(0, 100);
    if (!suggestions.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No routing suggestions right now." });
      return;
    }

    const grouped = groupBy(suggestions, (suggestion) => suggestion.targetKind);
    for (const [kind, group] of Object.entries(grouped)) {
      contentEl.createEl("h3", { text: `${capitalize(kind)} (${group.length})` });
      const list = contentEl.createDiv("dvd-list");
      for (const suggestion of group) {
        const item = list.createDiv("dvd-list-item");
        const main = item.createDiv("dvd-list-main");
        const link = main.createEl("a", { text: suggestion.file.basename });
        link.addEventListener("click", async () => {
          this.close();
          await this.app.workspace.getLeaf(false).openFile(suggestion.file);
        });
        main.createEl("div", { cls: "dvd-list-meta", text: suggestion.message });
        main.createEl("div", { cls: "dvd-list-meta", text: suggestion.file.path });

        const actions = item.createDiv("dvd-row-actions");
        const apply = actions.createEl("button", { cls: "dvd-small-button", text: "Apply" });
        apply.addEventListener("click", async () => {
          await this.plugin.applyRoutingSuggestion(suggestion);
          await this.onOpen();
        });

        const choose = actions.createEl("button", { cls: "dvd-small-button", text: "Route" });
        choose.addEventListener("click", () => new RouteNoteModal(this.app, this.plugin, suggestion.file, () => this.onOpen()).open());
      }
    }
  }
}

class NoteCollisionsModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Possible Note Collisions" });

    const data = await this.plugin.listDashboardData();
    const collisions = data.noteCollisions.slice(0, 100);
    if (!collisions.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No likely duplicate notes found." });
      return;
    }

    const list = contentEl.createDiv("dvd-list");
    for (const collision of collisions) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      const link = main.createEl("a", { text: collision.file.basename });
      link.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(collision.file);
      });
      const other = main.createEl("a", { text: collision.otherFile.basename });
      other.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(collision.otherFile);
      });
      main.createEl("div", { cls: "dvd-list-meta", text: collision.message });
      main.createEl("div", { cls: "dvd-list-meta", text: `${collision.file.path} - ${collision.otherFile.path}` });

      const actions = item.createDiv("dvd-row-actions");
      const openFirst = actions.createEl("button", { cls: "dvd-small-button", text: "Open First" });
      openFirst.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(collision.file);
      });

      const openSecond = actions.createEl("button", { cls: "dvd-small-button", text: "Open Second" });
      openSecond.addEventListener("click", async () => {
        this.close();
        await this.app.workspace.getLeaf(false).openFile(collision.otherFile);
      });

      const merge = actions.createEl("button", { cls: "dvd-small-button", text: "Merge First Into Second" });
      merge.addEventListener("click", async () => {
        await this.plugin.mergeNoteIntoNote(collision.file, collision.otherFile);
        await this.onOpen();
      });
    }
  }
}

class ProjectPickerModal extends Modal {
  constructor(app, options, resolve) {
    super(app);
    this.options = options;
    this.resolve = resolve;
    this.resolved = false;
    this.query = "";
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: this.options.title });

    const input = contentEl.createEl("input", {
      cls: "dvd-search-input",
      attr: { placeholder: "Search projects..." }
    });
    const results = contentEl.createDiv("dvd-picker-results");

    const render = () => {
      results.empty();
      const query = this.query.toLowerCase();
      const projects = (this.options.projects || [])
        .filter((folder) => !query || folder.name.toLowerCase().includes(query) || folder.path.toLowerCase().includes(query));

      if (!projects.length) {
        results.createEl("p", { cls: "dvd-empty", text: "No matching projects." });
        return;
      }

      for (const folder of projects) {
        const item = results.createDiv("dvd-picker-item");
        item.createEl("strong", { text: folder.name });
        item.createEl("div", { cls: "dvd-list-meta", text: folder.path });
        item.addEventListener("click", () => this.choose(folder));
      }
    };

    input.addEventListener("input", () => {
      this.query = input.value;
      render();
    });
    input.focus();
    render();
  }

  choose(folder) {
    this.resolved = true;
    this.resolve(folder);
    this.close();
  }

  onClose() {
    if (!this.resolved) this.resolve(null);
  }
}

function chooseProjectModal(app, options) {
  return new Promise((resolve) => {
    new ProjectPickerModal(app, options, resolve).open();
  });
}

class NotePickerModal extends Modal {
  constructor(app, options, resolve) {
    super(app);
    this.options = options;
    this.resolve = resolve;
    this.resolved = false;
    this.query = "";
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: this.options.title });

    const input = contentEl.createEl("input", {
      cls: "dvd-search-input",
      attr: { placeholder: this.options.placeholder || "Search notes..." }
    });
    const results = contentEl.createDiv("dvd-picker-results");

    const render = () => {
      results.empty();
      const query = this.query.toLowerCase();
      const files = (this.options.files || [])
        .filter((file) => !query || file.path.toLowerCase().includes(query) || file.basename.toLowerCase().includes(query))
        .slice(0, 60);

      if (!files.length) {
        results.createEl("p", { cls: "dvd-empty", text: "No matching notes." });
        return;
      }

      for (const file of files) {
        const item = results.createDiv("dvd-picker-item");
        item.createEl("strong", { text: file.basename });
        item.createEl("div", { cls: "dvd-list-meta", text: file.path });
        item.addEventListener("click", () => this.choose(file));
      }
    };

    input.addEventListener("input", () => {
      this.query = input.value;
      render();
    });
    input.focus();
    render();
  }

  choose(file) {
    this.resolved = true;
    this.resolve(file);
    this.close();
  }

  onClose() {
    if (!this.resolved) this.resolve(null);
  }
}

function chooseMarkdownNoteModal(app, options) {
  return new Promise((resolve) => {
    new NotePickerModal(app, options, resolve).open();
  });
}

class ActionLogModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: "Recent Plugin Actions" });

    const actions = this.plugin.settings.actionLog || [];
    if (!actions.length) {
      contentEl.createEl("p", { cls: "dvd-empty", text: "No plugin actions logged yet." });
      return;
    }

    const list = contentEl.createDiv("dvd-list");
    for (const action of actions.slice(0, 30)) {
      const item = list.createDiv("dvd-list-item");
      const main = item.createDiv("dvd-list-main");
      main.createEl("strong", { text: `${action.action}${action.undone ? " (undone)" : ""}` });
      main.createEl("div", { cls: "dvd-list-meta", text: formatDateTime(new Date(action.timestamp)) });
      if (action.sourcePath) main.createEl("div", { cls: "dvd-list-meta", text: `from: ${action.sourcePath}` });
      if (action.destinationPath) main.createEl("div", { cls: "dvd-list-meta", text: `to: ${action.destinationPath}` });
    }
  }
}

class ConfirmModal extends Modal {
  constructor(app, options, resolve) {
    super(app);
    this.options = options;
    this.resolve = resolve;
    this.resolved = false;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: this.options.title });
    contentEl.createEl("p", { text: this.options.message });

    const buttons = contentEl.createDiv("dvd-modal-actions");
    const confirm = buttons.createEl("button", { cls: "mod-cta", text: this.options.confirmText || "Confirm" });
    confirm.addEventListener("click", () => this.choose(true));
    const cancel = buttons.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.choose(false));
  }

  choose(value) {
    this.resolved = true;
    this.resolve(value);
    this.close();
  }

  onClose() {
    if (!this.resolved) this.resolve(false);
  }
}

class TextPromptModal extends Modal {
  constructor(app, options, resolve) {
    super(app);
    this.options = options;
    this.resolve = resolve;
    this.resolved = false;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("dvd-modal");
    contentEl.createEl("h2", { text: this.options.title });

    let value = this.options.defaultValue || "";
    new Setting(contentEl)
      .setName(this.options.label)
      .addText((text) => {
        text
          .setPlaceholder(this.options.placeholder || "")
          .setValue(value)
          .onChange((nextValue) => { value = nextValue; });
        text.inputEl.focus();
        text.inputEl.select();
      });

    const buttons = contentEl.createDiv("dvd-modal-actions");
    const confirm = buttons.createEl("button", { cls: "mod-cta", text: "Continue" });
    confirm.addEventListener("click", () => this.choose(value.trim()));
    const cancel = buttons.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.choose(""));
  }

  choose(value) {
    this.resolved = true;
    this.resolve(value);
    this.close();
  }

  onClose() {
    if (!this.resolved) this.resolve("");
  }
}

class DailyDashboardSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Daily Vault Dashboard" });

    containerEl.createEl("h3", { text: "Routing Rules" });
    this.routeSetting(containerEl, "Inbox", "inbox");
    this.routeSetting(containerEl, "Fleeting notes", "fleeting");
    this.routeSetting(containerEl, "Working notes", "working-note");
    this.routeSetting(containerEl, "Evergreen notes", "evergreen");
    this.routeSetting(containerEl, "MOCs", "mocs");
    this.routeSetting(containerEl, "Notes root", "notes");
    this.routeSetting(containerEl, "Sources", "sources");
    this.routeSetting(containerEl, "Article sources", "source:article");
    this.routeSetting(containerEl, "Album sources", "source:album");
    this.routeSetting(containerEl, "Readwise article sources", "source:readwise-article");
    this.routeSetting(containerEl, "Readwise book sources", "source:readwise-book");
    this.routeSetting(containerEl, "Readwise tweet sources", "source:readwise-tweet");
    this.routeSetting(containerEl, "Projects", "projects");
    this.routeSetting(containerEl, "Areas", "areas");
    this.routeSetting(containerEl, "Resources", "resources");
    this.routeSetting(containerEl, "Tag registry", "tag-registry");
    this.routeSetting(containerEl, "Digests", "digests");
    this.routeSetting(containerEl, "Archive", "archive");

    containerEl.createEl("h3", { text: "Templates" });
    this.routeSetting(containerEl, "Fleeting template", "template:fleeting");
    this.routeSetting(containerEl, "Working note template", "template:working-note");
    this.routeSetting(containerEl, "Evergreen template", "template:evergreen");
    this.routeSetting(containerEl, "Project template", "template:project");

    new Setting(containerEl)
      .setName("Open dashboard on startup")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.openOnStartup)
        .onChange(async (value) => {
          this.plugin.settings.openOnStartup = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Max action log entries")
      .addText((text) => text
        .setValue(String(this.plugin.settings.maxActionLogEntries || DEFAULT_SETTINGS.maxActionLogEntries))
        .onChange(async (value) => {
          const parsed = Number.parseInt(value, 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            this.plugin.settings.maxActionLogEntries = parsed;
            this.plugin.settings.actionLog = (this.plugin.settings.actionLog || []).slice(0, parsed);
            await this.plugin.saveSettings();
          }
        }));

    new Setting(containerEl)
      .setName("Old inbox note threshold")
      .setDesc("Days before an inbox note is flagged by Metadata Doctor.")
      .addText((text) => text
        .setValue(String(this.plugin.settings.metadataDoctorInboxAgeDays || DEFAULT_SETTINGS.metadataDoctorInboxAgeDays))
        .onChange(async (value) => {
          const parsed = Number.parseInt(value, 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            this.plugin.settings.metadataDoctorInboxAgeDays = parsed;
            await this.plugin.saveSettings();
          }
        }));

    new Setting(containerEl)
      .setName("Stale capture threshold")
      .setDesc("Days before an untriaged fleeting note is escalated in Daily Review.")
      .addText((text) => text
        .setValue(String(this.plugin.settings.staleCaptureAgeDays || DEFAULT_SETTINGS.staleCaptureAgeDays))
        .onChange(async (value) => {
          const parsed = Number.parseInt(value, 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            this.plugin.settings.staleCaptureAgeDays = parsed;
            await this.plugin.saveSettings();
          }
        }));
  }

  routeSetting(containerEl, name, routeKey) {
    new Setting(containerEl)
      .setName(name)
      .addText((text) => text
        .setValue(this.plugin.getRoute(routeKey))
        .onChange(async (value) => this.plugin.setRoute(routeKey, value)));
  }
}

function firstMeaningfulLine(text) {
  return (text || "").split("\n").map((line) => line.trim()).find(Boolean);
}

function sanitizeFileName(value) {
  return String(value)
    .replace(/[\\/:*?"<>|#^[\]]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "Fleeting Note";
}

function sanitizePathSegment(value) {
  return sanitizeFileName(value).replace(/\./g, " ").trim();
}

function quoteYaml(value) {
  return JSON.stringify(String(value));
}

function clonePlainObject(value) {
  try {
    return JSON.parse(JSON.stringify(value || {}));
  } catch (error) {
    return Object.assign({}, value || {});
  }
}

function stripFrontmatter(content) {
  return String(content || "").replace(/^---\n[\s\S]*?\n---\n?/, "");
}

function interpolateTemplate(content, replacements) {
  return String(content || "").replace(/\{\{([^}]+)\}\}/g, (match, key) => {
    const normalizedKey = key.trim();
    return replacements[normalizedKey] !== undefined ? String(replacements[normalizedKey]) : match;
  });
}

function ageInDays(timestamp) {
  return (Date.now() - timestamp) / 86400000;
}

function obsidianLink(file) {
  return `[[${file.path}|${file.basename}]]`;
}

function isPathInFolder(path, folderPath) {
  const folder = normalizePath(folderPath || "");
  if (!folder) return false;
  return path === folder || path.startsWith(`${folder}/`);
}

function confirmModal(app, options) {
  return new Promise((resolve) => {
    new ConfirmModal(app, options, resolve).open();
  });
}

function textPromptModal(app, options) {
  return new Promise((resolve) => {
    new TextPromptModal(app, options, resolve).open();
  });
}

function looksLikeUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

function normalizeTags(tags) {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map((tag) => String(tag).replace(/^#/, "")).filter(Boolean);
  if (typeof tags === "string") return tags.split(/[,\s]+/).map((tag) => tag.replace(/^#/, "")).filter(Boolean);
  return [];
}

function normalizeTag(tag) {
  return String(tag)
    .trim()
    .replace(/^#/, "")
    .replace(/_/g, "-")
    .replace(/\s+/g, "-")
    .toLowerCase();
}

function isPlaceholderTag(tag) {
  const normalized = normalizeTag(tag);
  return !normalized ||
    normalized === "tag" ||
    normalized === "tags" ||
    normalized === "tag1" ||
    normalized === "tag2" ||
    normalized === "tag3" ||
    normalized === "tag4" ||
    normalized === "tag5" ||
    normalized.includes("[") ||
    normalized.includes("]");
}

function isLikelyImportArtifactTag(tag) {
  const normalized = normalizeTag(tag);
  return /^x[0-9a-f]+$/i.test(normalized) ||
    /^\d+$/.test(normalized) ||
    normalized.startsWith("_edn") ||
    normalized.startsWith("_ednref") ||
    normalized === "https";
}

function uniqueFiles(files) {
  const seen = new Set();
  const result = [];
  for (const file of files) {
    if (seen.has(file.path)) continue;
    seen.add(file.path);
    result.push(file);
  }
  return result;
}

function uniqueStrings(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function valueMentionsProject(value, projectName, projectLink) {
  if (!value) return false;
  const values = Array.isArray(value) ? value : [value];
  return values.some((item) => {
    const text = String(item);
    return text === projectName ||
      text === projectLink ||
      text.includes(`[[${projectName}]]`) ||
      text.includes(`|${projectName}]]`) ||
      text.includes(projectName);
  });
}

function normalizeMocName(name) {
  return normalizeTag(String(name).replace(/^moc\s*-\s*/i, ""));
}

function sourceFolderRelativeName(sourceRoot, sourceFolder) {
  const root = normalizePath(sourceRoot || "");
  const folder = normalizePath(sourceFolder || "");
  if (!root || !folder || folder === root) return "";
  if (folder.startsWith(`${root}/`)) return folder.slice(root.length + 1);
  return folder;
}

function groupBy(values, keyFn) {
  return values.reduce((groups, value) => {
    const key = keyFn(value);
    groups[key] = groups[key] || [];
    groups[key].push(value);
    return groups;
  }, {});
}

function metadataIssueLabel(kind) {
  const labels = {
    "missing-type": "Missing Type",
    "missing-status": "Missing Status",
    "source-missing-source-type": "Source Missing Source Type",
    "working-note-missing-source": "Working Note Missing Source",
    "evergreen-no-links": "Evergreen Without Links",
    "old-inbox-note": "Old Inbox Notes",
    "wrong-folder-working-note": "Working Notes In Wrong Folder",
    "wrong-folder-evergreen": "Evergreen Notes In Wrong Folder",
    "wrong-folder-source": "Source Notes In Wrong Folder",
    "noncanonical-tags": "Noncanonical Tags",
    "placeholder-tags": "Placeholder Tags",
    "tag-not-in-registry": "Tags Not In Registry"
  };
  return labels[kind] || kind;
}

function mocSuggestionLabel(kind) {
  const labels = {
    "evergreen-unlinked": "Evergreen Notes Not Linked From A MOC",
    "stale-moc": "Stale MOCs",
    "tag-match": "Tag Matches",
    "cluster": "Possible New MOCs"
  };
  return labels[kind] || kind;
}

function formatDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function formatTime(date) {
  return [
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0")
  ].join("");
}

function formatDateTime(date) {
  return `${formatDate(date)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function byModifiedDesc(a, b) {
  return b.stat.mtime - a.stat.mtime;
}

function byModifiedAsc(a, b) {
  return a.stat.mtime - b.stat.mtime;
}

function parentPath(path) {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}

function defaultTypeFor(targetKind) {
  if (targetKind === "source") return "source";
  if (targetKind === "resource") return "resource";
  if (targetKind === "working-note") return "working-note";
  if (targetKind === "evergreen") return "evergreen";
  if (targetKind === "archive") return "archived";
  return "note";
}

function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function normalizeTitleForComparison(value) {
  return String(value || "")
    .replace(/^\d{4}-\d{2}-\d{2}\s+\d{4}\s+-\s+/, "")
    .replace(/\s+-\s+(working note|fleeting note)$/i, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function titleTokens(value) {
  const stopwords = new Set(["the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "from", "note", "notes"]);
  return normalizeTitleForComparison(value)
    .split(" ")
    .filter((token) => token.length > 2 && !stopwords.has(token));
}

function titleSimilarity(left, right) {
  const leftNorm = normalizeTitleForComparison(left);
  const rightNorm = normalizeTitleForComparison(right);
  if (!leftNorm || !rightNorm) return 0;
  if (leftNorm === rightNorm) return 1;
  if (leftNorm.includes(rightNorm) || rightNorm.includes(leftNorm)) {
    const shorter = Math.min(leftNorm.length, rightNorm.length);
    const longer = Math.max(leftNorm.length, rightNorm.length);
    return Math.max(0.72, shorter / longer);
  }

  const leftTokens = new Set(titleTokens(leftNorm));
  const rightTokens = new Set(titleTokens(rightNorm));
  if (!leftTokens.size || !rightTokens.size) return 0;

  const intersection = Array.from(leftTokens).filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return intersection / union;
}

function markdownLinks(files) {
  if (!files.length) return "- None";
  return files.map((file) => `- ${obsidianLink(file)}`).join("\n");
}

function markdownProjectSummaries(summaries) {
  const focused = summaries.filter((summary) => summary.attentionScore > 0).slice(0, 12);
  if (!focused.length) return "- No projects need obvious attention.";
  return focused
    .map((summary) => `- ${summary.projectLink} - attention ${summary.attentionScore}: ${summary.attentionReasons.join("; ")}`)
    .join("\n");
}

function attentionClass(score) {
  if (score >= 60) return "dvd-pill dvd-attention-high";
  if (score >= 30) return "dvd-pill dvd-attention-medium";
  return "dvd-pill dvd-attention-low";
}
