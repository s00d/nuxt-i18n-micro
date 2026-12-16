import { defineEventHandler } from 'h3'

// dev-hmr-watcher.spec.ts edits this route to make Nitro rebuild after `nuxi typecheck`
export default defineEventHandler(() => 'probe')
