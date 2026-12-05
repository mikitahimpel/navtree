/**
 * Codegen from the schema:
 *   generated/nav.json                  platform-neutral description (input for any generator)
 *   generated/Sheet.swift               iOS types + parser
 *   generated/Sheet.kt                  Android types + parser
 *   generated/apple-app-site-association
 *   generated/assetlinks.json
 *
 * Deliberately simple string templates: the point is that every platform's types
 * come from one source, so they cannot drift.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { CodecMeta, Shape } from '../src/core/index.ts';
import { screensOf } from '../src/core/index.ts';
import { nav } from '../example/nav/nav.ts';

const out = new URL('../generated/', import.meta.url);
mkdirSync(out, { recursive: true });
const write = (name: string, content: string) => writeFileSync(new URL(name, out), content.trimStart());

// ---------------------------------------------------------------------------
// nav.json
// ---------------------------------------------------------------------------

const shapeJson = (shape: Shape) => Object.entries(shape).map(([name, c]) => ({ name, ...c.meta }));

const sheets = [...nav.sheetRegistry.values()].map((s) => ({
  kind: s.kind,
  module: s.module,
  args: shapeJson(s.args),
  requires: s.requires,
  data: s.data,
  hasParent: Boolean(s.parent),
}));

const json = {
  version: nav.version,
  guards: Object.fromEntries(Object.entries(nav.shared.guards).map(([k, shape]) => [k, shapeJson(shape)])),
  modules: Object.values(nav.modules).map((m) => ({
    id: m.id,
    config: m.config,
    requires: m.requires,
    tabs: m.tabs,
    screens: Object.entries(screensOf(m)).map(([name, s]) => ({ name, path: s.path, args: shapeJson(s.args ?? {}) })),
  })),
  sheets,
  links: Object.keys(nav.links as object),
};
write('nav.json', JSON.stringify(json, null, 2) + '\n');

// ---------------------------------------------------------------------------
// Helpers for native type names
// ---------------------------------------------------------------------------

const pascal = (s: string) => s.replace(/(^|[-_.])(\w)/g, (_, __, c: string) => c.toUpperCase());
const camel = (s: string) => pascal(s).replace(/^\w/, (c) => c.toLowerCase());

const enums = new Map<string, readonly string[]>();
const brands = new Map<string, string | undefined>();

function nativeType(meta: CodecMeta, owner: string, arg: string, lang: 'swift' | 'kotlin'): string {
  let base: string;
  if (meta.type === 'int') base = lang === 'swift' ? 'Int' : 'Int';
  else if (meta.type === 'enum') {
    base = pascal(`${owner}-${arg}`);
    enums.set(base, meta.values ?? []);
  } else if (meta.brand) {
    base = meta.brand;
    brands.set(meta.brand, meta.pattern);
  } else base = 'String';
  return meta.optional ? `${base}?` : base;
}

const byModule = (module: string | null) => sheets.filter((s) => s.module === module);
const local = (kind: string) => kind.split('.').pop()!;
const modules = Object.keys(nav.modules);

// ---------------------------------------------------------------------------
// Swift
// ---------------------------------------------------------------------------

const swiftCase = (s: (typeof sheets)[number], owner: string) => {
  const args = s.args.map((a) => `${a.name}: ${nativeType(a, owner, a.name, 'swift')}`).join(', ');
  return `    case ${camel(local(s.kind))}${args ? `(${args})` : ''}`;
};

const swiftModuleEnums = modules
  .map((m) => `public enum ${pascal(m)}Sheet: Hashable, Sendable {\n${byModule(m).map((s) => swiftCase(s, s.kind)).join('\n')}\n}`)
  .join('\n\n');

const swiftMain = `public enum Sheet: Hashable, Sendable {
${byModule(null).map((s) => swiftCase(s, s.kind)).join('\n')}
${modules.map((m) => `    case ${camel(m)}(${pascal(m)}Sheet)`).join('\n')}
}`;

const swiftBrands = () =>
  [...brands]
    .map(
      ([name, pattern]) => `public struct ${name}: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init?(rawValue: String) {
        ${pattern ? `guard rawValue.range(of: #"${pattern}"#, options: .regularExpression) != nil else { return nil }` : 'guard !rawValue.isEmpty else { return nil }'}
        self.rawValue = rawValue
    }
}`,
    )
    .join('\n\n');

const swiftEnums = () =>
  [...enums]
    .map(([name, values]) => `public enum ${name}: String, Hashable, Sendable {\n${values.map((v) => `    case ${camel(v)} = "${v}"`).join('\n')}\n}`)
    .join('\n\n');

const swiftBody = `${swiftMain}\n\n${swiftModuleEnums}`;
write(
  'Sheet.swift',
  `
// GENERATED from nav.schema. Do not edit.
// Schema version ${nav.version}

import Foundation

${swiftBody}

${swiftBrands()}

${swiftEnums()}

/// Guards the app must implement. Adding a guard to the schema breaks the build until it is implemented.
public protocol NavGuards {
${Object.entries(json.guards)
  .map(([name, args]) => {
    const params = args.map((a) => `${a.name}: ${nativeType(a, name, a.name, 'swift')}`).join(', ');
    return `    func ${camel(name)}(${params}) async -> GuardResult`;
  })
  .join('\n')}
}

public enum GuardResult { case allow, drop, login, redirect([Sheet]) }
`,
);

// ---------------------------------------------------------------------------
// Kotlin
// ---------------------------------------------------------------------------

enums.clear();
brands.clear();

const ktClass = (s: (typeof sheets)[number], parent: string, indent: string) => {
  const name = pascal(local(s.kind));
  const args = s.args.map((a) => `val ${a.name}: ${nativeType(a, s.kind, a.name, 'kotlin')}`).join(', ');
  return args ? `${indent}@Serializable data class ${name}(${args}) : ${parent}` : `${indent}@Serializable data object ${name} : ${parent}`;
};

const ktBody = `@Serializable
sealed interface Sheet {
${byModule(null).map((s) => ktClass(s, 'Sheet', '    ')).join('\n')}
${modules
  .map(
    (m) => `
    @Serializable
    sealed interface ${pascal(m)} : Sheet {
${byModule(m).map((s) => ktClass(s, pascal(m), '        ')).join('\n')}
    }`,
  )
  .join('\n')}
}`;

write(
  'Sheet.kt',
  `
// GENERATED from nav.schema. Do not edit.
// Schema version ${nav.version}

package app.nav

import kotlinx.serialization.Serializable

${ktBody}

${[...brands]
  .map(
    ([name, pattern]) => `@JvmInline
@Serializable
value class ${name} private constructor(val raw: String) {
    companion object {
        private val pattern = Regex("""${pattern ?? '.+'}""")
        fun parse(raw: String): ${name}? = if (pattern.matches(raw)) ${name}(raw) else null
    }
}`,
  )
  .join('\n\n')}

${[...enums].map(([name, values]) => `@Serializable\nenum class ${name}(val raw: String) { ${values.map((v) => `${pascal(v).toUpperCase()}("${v}")`).join(', ')} }`).join('\n\n')}

/** Guards the app must implement. Adding a guard to the schema breaks the build until it is implemented. */
interface NavGuards {
${Object.entries(json.guards)
  .map(([name, args]) => {
    const params = args.map((a) => `${a.name}: ${nativeType(a, name, a.name, 'kotlin')}`).join(', ');
    return `    suspend fun ${camel(name)}(${params}): GuardResult`;
  })
  .join('\n')}
}

sealed interface GuardResult {
    data object Allow : GuardResult
    data object Drop : GuardResult
    data object Login : GuardResult
    data class Redirect(val sheets: List<Sheet>) : GuardResult
}
`,
);

// ---------------------------------------------------------------------------
// Universal links / App links
// ---------------------------------------------------------------------------

// Keep the patterns broad (/l/*): Apple caches this file, so evolve inside the resolver, not here.
const prefixes = [...new Set(json.links.map((l) => `/${l.split('/').filter(Boolean)[0]}/*`))];

write(
  'apple-app-site-association',
  JSON.stringify(
    { applinks: { details: [{ appIDs: ['TEAMID.com.example.app'], components: prefixes.map((p) => ({ '/': p })) }] } },
    null,
    2,
  ) + '\n',
);

write(
  'assetlinks.json',
  JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'com.example.app',
          sha256_cert_fingerprints: ['<UPLOAD_KEY_SHA256>', '<PLAY_APP_SIGNING_KEY_SHA256>'],
        },
      },
    ],
    null,
    2,
  ) + '\n',
);

console.log('Generated:', ['nav.json', 'Sheet.swift', 'Sheet.kt', 'apple-app-site-association', 'assetlinks.json'].join(', '));
