import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'

export function scopeEmbeddedCss(css) {
  const root = postcss.parse(css)
  const animations = new Map()
  root.walkAtRules(/keyframes$/, rule => {
    const name = rule.params
    const scoped = `wk-embedded-${name}`
    animations.set(name, scoped)
    rule.params = scoped
  })
  root.walkDecls(/animation/, declaration => {
    declaration.value = declaration.value.replace(/[\w-]+/g, value => animations.get(value) || value)
  })
  root.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
    rule.selector = selectorParser(selectors => {
      selectors.each(selector => {
        selector.walk(node => {
          if ((node.type === 'pseudo' && node.value === ':root') ||
              (node.type === 'tag' && ['html', 'body'].includes(node.value)) ||
              (node.type === 'id' && node.value === 'app')) {
            node.replaceWith(selectorParser.className({ value: 'weknora-scope' }))
          }
        })
        if (!selector.toString().includes('.weknora-scope')) {
          selector.prepend(selectorParser.combinator({ value: ' ' }))
          selector.prepend(selectorParser.className({ value: 'weknora-scope' }))
        }
      })
    }).processSync(rule.selector)
    rule.selector = rule.selector.replace(/\.weknora-scope\s+\.weknora-scope/g, '.weknora-scope')
  })
  return root.toString()
}
