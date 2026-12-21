/** Profile switcher — host entry. */
import { applyHost } from './lib/host.js'

/** RPC channels need both the Host Connection service and its WebServer. */
export const inject = ['connection', 'webServer']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{registryRoot?: string} | undefined} config
 */
export function apply(ctx, config) {
  applyHost(ctx, config)
}
