import fs from 'node:fs';
import path from 'node:path';

const IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  '__pycache__',
  '.venv',
  'venv',
  'env',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  '.pytest_cache',
  '.mypy_cache',
  'target',
  'vendor',
  'coverage',
  '.idea',
  '.vscode',
]);

const CODE_EXTS = new Set([
  '.py',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.sql',
  '.prisma',
  '.go',
  '.rs',
  '.java',
]);

const MAX_FILES_PER_WORKSPACE = 250;
const MAX_FILE_BYTES = 128 * 1024;
const MAX_DEPTH = 4;

function walkFiles(rootDir, maxFiles = MAX_FILES_PER_WORKSPACE) {
  const files = [];
  const queue = [{ dir: rootDir, depth: 0 }];

  while (queue.length > 0 && files.length < maxFiles) {
    const { dir, depth } = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= maxFiles) break;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
        if (depth < MAX_DEPTH) queue.push({ dir: full, depth: depth + 1 });
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  }
  return files;
}

function readSmallText(filePath) {
  try {
    const st = fs.statSync(filePath);
    if (st.size > MAX_FILE_BYTES) return '';
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function addUnique(arr, val, max = 25) {
  if (!val || arr.length >= max) return;
  if (!arr.includes(val)) arr.push(val);
}

function detectProjectRoots(workspaceDir) {
  // Check if workspace root itself is a project, or a multi-project container folder
  let topEntries = [];
  try {
    topEntries = fs.readdirSync(workspaceDir, { withFileTypes: true });
  } catch {
    return [{ name: path.basename(workspaceDir), dir: workspaceDir }];
  }

  const rootHasManifest = topEntries.some(
    (e) =>
      e.isFile() &&
      ['package.json', 'pyproject.toml', 'requirements.txt', 'Cargo.toml', 'go.mod', 'app.py', 'main.py'].includes(
        e.name
      )
  );
  if (rootHasManifest) {
    return [{ name: path.basename(workspaceDir), dir: workspaceDir }];
  }

  const subDirs = topEntries
    .filter((e) => e.isDirectory() && !IGNORE_DIRS.has(e.name) && !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 16)
    .map((e) => ({ name: e.name, dir: path.join(workspaceDir, e.name) }));

  return subDirs.length > 0
    ? subDirs
    : [{ name: path.basename(workspaceDir), dir: workspaceDir }];
}

function scanSingleProject(name, projectDir, maxFiles) {
  const files = walkFiles(projectDir, maxFiles);
  const stack = [];
  const commands = [];
  const entrypoints = [];
  const routes = [];
  const tables = [];
  const modules = [];

  for (const full of files) {
    const rel = path.relative(projectDir, full).replace(/\\/g, '/');
    const base = path.basename(full);
    const ext = path.extname(full).toLowerCase();

    if (base === 'package.json' && !rel.includes('/')) {
      const txt = readSmallText(full);
      try {
        const pkg = JSON.parse(txt);
        const deps = Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) });
        for (const fw of ['next', 'react', 'vue', 'svelte', 'express', 'fastify', 'koa', 'vite', 'typescript', 'prisma']) {
          if (deps.includes(fw)) addUnique(stack, fw, 8);
        }
        if (stack.length === 0) addUnique(stack, 'node', 8);
        if (pkg.scripts && typeof pkg.scripts === 'object') {
          for (const k of ['dev', 'start', 'build', 'test', 'lint']) {
            if (pkg.scripts[k]) {
              addUnique(commands, `${k}: ${String(pkg.scripts[k]).slice(0, 50)}`, 6);
            }
          }
        }
        if (pkg.main) addUnique(entrypoints, String(pkg.main), 6);
      } catch {
        // Ignore invalid package.json
      }
      continue;
    }

    if (base === 'requirements.txt' || base === 'pyproject.toml') {
      addUnique(stack, 'python', 8);
      const txt = readSmallText(full).toLowerCase();
      for (const fw of ['flask', 'fastapi', 'django', 'sqlalchemy', 'torch', 'pandas', 'scrapy', 'pytest', 'streamlit']) {
        if (txt.includes(fw)) addUnique(stack, fw, 8);
      }
      continue;
    }

    if (base === 'Cargo.toml') addUnique(stack, 'rust', 8);
    if (base === 'go.mod') addUnique(stack, 'go', 8);

    if (!CODE_EXTS.has(ext)) continue;
    const text = readSmallText(full);
    if (!text) continue;

    if (ext === '.py') {
      addUnique(stack, 'python', 8);
      if (/if\s+__name__\s*==\s*['"]__main__['"]/.test(text)) {
        addUnique(entrypoints, rel, 6);
      }
      // Flask / FastAPI routes
      const pyRouteRe = /@\w+\.(route|get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/g;
      let m;
      while ((m = pyRouteRe.exec(text)) !== null) {
        const verb = m[1] === 'route' ? '' : `${m[1].toUpperCase()} `;
        addUnique(routes, `${verb}${m[2]} (${rel})`, 20);
      }
      // SQLAlchemy __tablename__ / sqlite CREATE TABLE
      const tblRe = /__tablename__\s*=\s*['"]([A-Za-z0-9_]+)['"]/g;
      while ((m = tblRe.exec(text)) !== null) addUnique(tables, m[1], 20);

      const sqlInPyRe = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+[`"'\[]?([A-Za-z0-9_]+)[`"'\]]?/gi;
      while ((m = sqlInPyRe.exec(text)) !== null) addUnique(tables, m[1], 20);

      // Top-level defs/classes summary
      const syms = [];
      const symRe = /^(?:class|def|async def)\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
      while ((m = symRe.exec(text)) !== null && syms.length < 4) {
        if (!m[1].startsWith('_')) syms.push(m[1]);
      }
      if (syms.length > 0) addUnique(modules, `${rel}: ${syms.join(', ')}`, 10);
    } else if (['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx'].includes(ext)) {
      const jsRouteRe = /\b(?:app|router|server)\.(get|post|put|delete|patch|use)\(\s*['"`]([^'"`]+)['"`]/g;
      let m;
      while ((m = jsRouteRe.exec(text)) !== null) {
        addUnique(routes, `${m[1].toUpperCase()} ${m[2]} (${rel})`, 20);
      }
      const syms = [];
      const expRe = /export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
      while ((m = expRe.exec(text)) !== null && syms.length < 4) {
        syms.push(m[1]);
      }
      if (syms.length > 0) addUnique(modules, `${rel}: ${syms.join(', ')}`, 10);
    } else if (ext === '.sql') {
      const sqlRe = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+[`"'\[]?([A-Za-z0-9_]+)[`"'\]]?/gi;
      let m;
      while ((m = sqlRe.exec(text)) !== null) addUnique(tables, m[1], 20);
    } else if (ext === '.prisma') {
      const prRe = /^model\s+([A-Za-z0-9_]+)\s*\{/gm;
      let m;
      while ((m = prRe.exec(text)) !== null) addUnique(tables, m[1], 20);
    }
  }

  return {
    name,
    relDir: name,
    fileCount: files.length,
    stack,
    commands,
    entrypoints,
    routes,
    tables,
    modules,
  };
}

export function computeWorkspaceFingerprint(workspaceDir) {
  const roots = detectProjectRoots(workspaceDir);
  const parts = [];
  for (const r of roots.slice(0, 12)) {
    const files = walkFiles(r.dir, 60);
    let maxMtime = 0;
    for (const f of files) {
      try {
        const m = Math.floor(fs.statSync(f).mtimeMs);
        if (m > maxMtime) maxMtime = m;
      } catch {
        // Ignore vanished files
      }
    }
    parts.push(`${r.name}:${files.length}:${maxMtime}`);
  }
  return parts.join('|');
}

export function scanWorkspace(workspaceDir) {
  const absDir = path.resolve(workspaceDir);
  const roots = detectProjectRoots(absDir);
  const perProjectBudget = Math.max(
    30,
    Math.floor(MAX_FILES_PER_WORKSPACE / Math.max(1, roots.length))
  );

  const projects = roots
    .map((r) => scanSingleProject(r.name, r.dir, perProjectBudget))
    .filter(
      (p) =>
        p.stack.length > 0 ||
        p.routes.length > 0 ||
        p.tables.length > 0 ||
        p.entrypoints.length > 0 ||
        p.commands.length > 0 ||
        p.modules.length > 0
    );

  return {
    workspace: absDir,
    scannedAt: new Date().toISOString(),
    fingerprint: computeWorkspaceFingerprint(absDir),
    projects,
  };
}
