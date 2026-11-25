import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { scopeEmbeddedCss } from './embedded/scope-css.mjs'
import { copyPdfJsWasm } from './scripts/copy-pdfjs-wasm.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const require = createRequire(import.meta.url)
const pptx = dirname(require.resolve('@vue-office/pptx/package.json'))
let outputDirectory = resolve(root, 'dist-embedded')

export default defineConfig(({ mode }) => ({
  root,
  base: './',
  css: { postcss: { plugins: [] } },
  resolve: {
    alias: {
      '@': resolve(root, 'src'),
      '@vue-office/pptx': resolve(pptx, 'lib/v3/vue-office-pptx.mjs'),
    },
    dedupe: ['vue', 'vue-demi', 'pinia', 'vue-router'],
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    __FRONTEND_VERSION__: JSON.stringify('0.9.0'),
    __FRONTEND_COMMIT__: JSON.stringify('sono-integration'),
    __SUMFEN_INSTANCE_ID__: JSON.stringify(loadEnv(mode, resolve(root, '..'), 'SUMFEN_INSTANCE_ID').SUMFEN_INSTANCE_ID?.trim() || 'knowledge'),
  },
  plugins: [
    {
      name: 'weknora-embedded-portals',
      enforce: 'pre',
      transform(code, id) {
        if (!id.startsWith(resolve(root, 'src').replace(/\\/g, '/')) || id.includes('?') || !/\.(vue|ts)$/.test(id)) return
        return code
          .replace(/(<[Tt]eleport\b[^>]*\bto=["'])body(["'])/g, '$1#weknora-overlays$2')
          .replace(/(<[Tt]eleport\b[^>]*:to="[^"]*)'body'/g, "$1'#weknora-overlays'")
          .replace(/(\battach:\s*)'body'/g, "$1'#weknora-overlays'")
          .replace(/(\battach=")body(")/g, '$1#weknora-overlays$2')
      },
    },
    vue(),
    vueJsx(),
    {
      name: 'weknora-embedded-styles',
      enforce: 'post',
      configResolved(config) {
        outputDirectory = resolve(config.root, config.build.outDir)
      },
      generateBundle(_options, bundle) {
        for (const output of Object.values(bundle)) {
          if (output.type === 'asset' && output.fileName.endsWith('.css')) {
            output.source = scopeEmbeddedCss(String(output.source))
          }
        }
      },
      closeBundle() {
        const pdf = require.resolve('pdfjs-dist/legacy/build/pdf.mjs')
        copyPdfJsWasm(resolve(dirname(pdf), '../../wasm'), resolve(outputDirectory, 'pdfjs/wasm'))
      },
    },
  ],
  build: {
    target: 'esnext',
    outDir: 'dist-embedded',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: resolve(root, 'src/embedded/index.ts'),
      formats: ['es'],
      fileName: () => 'index.js',
      cssFileName: 'weknora',
    },
    rollupOptions: {
      output: {
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: asset => asset.names.some(name => name.endsWith('.css')) ? 'weknora.css' : 'assets/[name]-[hash][extname]',
      },
    },
  },
}))
