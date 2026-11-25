import type { EmbeddedOptions } from './contracts'

let options: EmbeddedOptions | undefined
let requestController = new AbortController()
let roots: HTMLElement[] = []
let assetsBase = ''

export function configureEmbedded(value: EmbeddedOptions, base = '') {
  options = value
  assetsBase = base
}

export function getStaticAssetUrl(path: string) {
  return options ? new URL(path, assetsBase).href : `${import.meta.env.BASE_URL}${path}`
}

export function embeddedOptions() {
  return options
}

export function setEmbeddedRoots(value: HTMLElement[]) {
  roots = value
}

export function getThemeRoots() {
  return options ? roots : [document.documentElement]
}

export function getContentRoot() {
  return options ? roots[0] : document.body
}

export function isEmbeddedTarget(target: EventTarget | null) {
  return !options || (target instanceof Node && roots.some(root => root.contains(target) && !root.closest('[hidden]')))
}

export function queryEmbeddedElements<T extends Element = HTMLElement>(selector: string): T[] {
  return options ? roots.flatMap(root => [...root.querySelectorAll<T>(selector)]) : [...document.querySelectorAll<T>(selector)]
}

export function abortEmbeddedRequests() {
  requestController.abort()
  requestController = new AbortController()
}

export function embeddedSignal(signal?: AbortSignal) {
  if (!options) return signal
  return signal ? AbortSignal.any([signal, requestController.signal]) : requestController.signal
}
