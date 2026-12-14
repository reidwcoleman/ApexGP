// Code navigation across the sketch's files, like the desktop IDE's language server gives:
// Go to Definition (F12, Ctrl/Cmd+click), Peek, Find All References (Shift+F12),
// Rename Symbol (F2) and Go to Symbol in File (Shift+Ctrl+O).
// It reads the code itself (no compiler), so it knows the sketch's own functions, variables,
// #defines, classes, structs and enums.

const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'return', 'else', 'do', 'case', 'sizeof', 'new', 'delete', 'goto', 'break', 'continue', 'default', 'typedef', 'using', 'namespace', 'template', 'operator']);
const SKIP_TOKEN = /comment|string/;

// Lines with comments and strings blanked out (same length), so patterns don't match inside them.
function codeLines(monaco, model) {
  const lines = model.getLinesContent();
  const tokens = monaco.editor.tokenize(model.getValue(), model.getLanguageId());
  return lines.map((line, i) => {
    const ts = tokens[i] || [];
    let out = '';
    for (let k = 0; k < ts.length; k++) {
      const from = ts[k].offset, to = k + 1 < ts.length ? ts[k + 1].offset : line.length;
      const part = line.slice(from, to);
      out += SKIP_TOKEN.test(ts[k].type) ? ' '.repeat(part.length) : part;
    }
    return ts.length ? out : line;
  });
}

const SYMBOL_PATTERNS = [
  { kind: 'Constant', re: /^\s*#\s*define\s+([A-Za-z_]\w*)/ },
  { kind: 'Class', re: /^\s*(?:typedef\s+)?(class|struct|union)\s+([A-Za-z_]\w*)\s*(?:[:{]|$)/, group: 2 },
  { kind: 'Enum', re: /^\s*(?:typedef\s+)?enum\s+(?:class\s+)?([A-Za-z_]\w*)/ },
  // return type, name, ( ... ) and no ';' at the end: a function definition
  { kind: 'Function', re: /^\s*(?:(?:static|inline|virtual|const|unsigned|signed|volatile|extern|constexpr)\s+)*[A-Za-z_][\w:<>,]*(?:\s*[*&]+\s*|\s+)((?:[A-Za-z_]\w*::)?~?[A-Za-z_]\w*)\s*\([^;]*$/, def: true },
  // a variable: type name = ...; / type name; / type name[...]
  { kind: 'Variable', re: /^\s*(?:(?:static|const|volatile|unsigned|signed|extern|constexpr|long|short)\s+)*[A-Za-z_][\w:<>]*(?:\s*[*&]+\s*|\s+)([A-Za-z_]\w*)\s*(?:=|;|\[|,)/ },
];

function symbolsOf(monaco, model) {
  const out = [];
  let depth = 0;
  codeLines(monaco, model).forEach((line, i) => {
    for (const p of SYMBOL_PATTERNS) {
      const m = line.match(p.re);
      if (!m) continue;
      let name = m[p.group || 1];
      if (!name || KEYWORDS.has(name) || KEYWORDS.has(line.trim().split(/\s|\(/)[0])) continue;
      // Variables only at file scope or as function locals at the top of a block; skip statements like "x = 1;".
      if (p.kind === 'Variable' && /^\s*[A-Za-z_]\w*\s*=/.test(line)) continue;
      if (p.kind === 'Function' && depth > 0 && !/::/.test(name)) continue; // a call inside a function, not a definition
      const short = name.split('::').pop();
      const col = m.index + m[0].lastIndexOf(name) + name.length - short.length + 1;
      out.push({ name: short, full: name, kind: p.kind, line: i + 1, col, depth, def: !!p.def });
      break;
    }
    for (const ch of line) { if (ch === '{') depth++; else if (ch === '}') depth = Math.max(0, depth - 1); }
  });
  return out;
}

function wordRanges(monaco, model, word) {
  const re = new RegExp(`\\b${word.replace(/[$]/g, '\\$&')}\\b`, 'g');
  const res = [];
  codeLines(monaco, model).forEach((line, i) => {
    for (const m of line.matchAll(re)) res.push(new monaco.Range(i + 1, m.index + 1, i + 1, m.index + 1 + word.length));
  });
  return res;
}

/** sketch(): [{ model, open() }] for every file of the open sketch; openAt(model, range) shows it. */
export function registerNavigation(monaco, { sketch, openAt }) {
  const lang = 'arduino';
  const inSketch = (model) => sketch().some((f) => f.model === model);
  const K = monaco.languages.SymbolKind;

  monaco.languages.registerDefinitionProvider(lang, {
    provideDefinition(model, pos) {
      const w = model.getWordAtPosition(pos);
      if (!w || !inSketch(model)) return null;
      const hits = [];
      for (const { model: m } of sketch()) {
        for (const s of symbolsOf(monaco, m)) {
          if (s.name !== w.word) continue;
          // Local variables count only in the file and above the cursor.
          if (s.kind === 'Variable' && s.depth > 0 && (m !== model || s.line > pos.lineNumber)) continue;
          hits.push({ s, m });
        }
      }
      if (!hits.length) return null;
      // Prefer a function body over a prototype, a local over a global, this file over others.
      hits.sort((a, b) => (b.s.def - a.s.def) || (b.s.depth - a.s.depth) || ((b.m === model) - (a.m === model)));
      const best = hits.filter((h) => h.s.kind === hits[0].s.kind);
      return best.map(({ s, m }) => ({ uri: m.uri, range: new monaco.Range(s.line, s.col, s.line, s.col + s.name.length) }));
    },
  });

  monaco.languages.registerReferenceProvider(lang, {
    provideReferences(model, pos) {
      const w = model.getWordAtPosition(pos);
      if (!w || !inSketch(model)) return [];
      return sketch().flatMap(({ model: m }) => wordRanges(monaco, m, w.word).map((range) => ({ uri: m.uri, range })));
    },
  });

  monaco.languages.registerRenameProvider(lang, {
    resolveRenameLocation(model, pos) {
      const w = model.getWordAtPosition(pos);
      if (!w || KEYWORDS.has(w.word)) return { rejectReason: 'This element can’t be renamed.', range: null, text: '' };
      return { range: new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn), text: w.word };
    },
    provideRenameEdits(model, pos, newName) {
      const w = model.getWordAtPosition(pos);
      if (!w) return null;
      if (!/^[A-Za-z_]\w*$/.test(newName)) return { edits: [], rejectReason: `“${newName}” isn’t a valid name.` };
      const edits = sketch().flatMap(({ model: m }) => wordRanges(monaco, m, w.word).map((range) => ({ resource: m.uri, versionId: undefined, textEdit: { range, text: newName } })));
      return { edits };
    },
  });

  monaco.languages.registerDocumentSymbolProvider(lang, {
    provideDocumentSymbols(model) {
      return symbolsOf(monaco, model).filter((s) => s.depth === 0 || s.def).map((s) => {
        const range = new monaco.Range(s.line, 1, s.line, model.getLineMaxColumn(s.line));
        return { name: s.full, detail: '', kind: K[s.kind] ?? K.Variable, range, selectionRange: new monaco.Range(s.line, s.col, s.line, s.col + s.name.length), tags: [] };
      });
    },
  });

  // Ctrl/Cmd+click and F12 into another tab of the sketch.
  monaco.editor.registerEditorOpener({
    openCodeEditor(_source, resource, selection) {
      const f = sketch().find((x) => x.model.uri.toString() === resource.toString());
      if (!f) return false;
      openAt(f, selection);
      return true;
    },
  });
}

export const _test = { symbolsOf, wordRanges };
