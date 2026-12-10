import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function fileFromHere(relative: string): string {
  const pathname = decodeURIComponent(new URL(relative, import.meta.url).pathname);
  return pathname.replace(/^\/([A-Za-z]:\/)/, '$1');
}

// This config is typechecked without @types/node, so the file read stays a dynamic import.
const readText = new Function(
  'path',
  'return import("node:fs/promises").then((fs) => fs.readFile(path, "utf8"))',
) as (path: string) => Promise<string>;

const exceljsBrowser = fileFromHere('./node_modules/exceljs/dist/exceljs.min.js');
const zustandBrowser = fileFromHere('./src/shims/zustand.ts');

// Omitting components/customNodes makes the editor replace its store lists with a fresh []
// after mount, which React Flow reports as a new nodeTypes object.
function keepJdmNodeLists(code: string): string {
  return code
    .replace(
      'components: Array.isArray(l) ? l : []',
      'components: Array.isArray(l) ? l : E.getState().components',
    )
    .replace(
      'customNodes: Array.isArray(s) ? s : []',
      'customNodes: Array.isArray(s) ? s : E.getState().customNodes',
    );
}

function jdmEditorFixes(): Plugin {
  return {
    name: 'jdm-editor-fixes',
    enforce: 'pre',
    transform(code, id) {
      const normalized = id.replaceAll('\\', '/');
      if (!normalized.includes('@gorules/jdm-editor/dist/index.js')) return null;
      if (!code.includes('components: Array.isArray(l) ? l : []')) return null;
      return keepJdmNodeLists(code);
    },
  };
}

// No Tailwind here on purpose: the platform's own styles are hand-rolled CSS (src/styles), and
// an application built with those classes looks native the moment it is integrated.
export default defineConfig({
  plugins: [jdmEditorFixes(), react()],
  resolve: {
    // '@/…' → src/…, the alias the platform's frontend also supports.
    alias: [
      { find: '@', replacement: '/src' },
      // jdm-editor imports the Node entry of exceljs, which touches `stream` in the browser.
      { find: /^exceljs$/, replacement: exceljsBrowser },
      // The editor's store hook always passes an equality function. Zustand 4 warns about
      // that on `zustand`; `zustand/traditional` is the same call without the warning.
      { find: /^zustand$/, replacement: zustandBrowser },
    ],
  },
  optimizeDeps: {
    // Keep the wasm glue next to zen_engine_wasm_bg.wasm so Vite serves it as application/wasm.
    exclude: ['@gorules/zen-engine-wasm'],
    esbuildOptions: {
      plugins: [
        {
          name: 'jdm-editor-fixes',
          setup(build) {
            build.onLoad({ filter: /@gorules[\\/]jdm-editor[\\/]dist[\\/]index\.js$/ }, async (args) => ({
              contents: keepJdmNodeLists(await readText(args.path)),
              loader: 'js',
            }));
          },
        },
      ],
    },
  },
  server: {
    port: 5175,
    strictPort: true,
    // app.manifest.json lives one level up, next to the backend; allow Vite to serve it.
    fs: { allow: ['..'] },
  },
  css: {
    preprocessorOptions: {
      scss: {
        loadPaths: ['src'],
      },
    },
  },
});
