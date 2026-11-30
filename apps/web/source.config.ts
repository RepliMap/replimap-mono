import { defineConfig, defineDocs } from 'fumadocs-mdx/config'

export const { docs, meta } = defineDocs({
  dir: 'content/docs',
  // Only .mdx pages: stray local .md notes in this folder must not break the build.
  docs: { files: ['**/*.mdx'] },
})

export default defineConfig()
