import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ALL_CATEGORY,
  buildMcpCreatePayload,
  extractCategories,
  filterMarketplaceItems,
  findInstalledCatalogSkill,
  findInstalledMcpService,
} from './marketplaceHelpers'
import type { MarketplaceMCPItem } from './marketplaceApi'

describe('marketplaceHelpers', () => {
  it('extracts unique categories and filters by category & keyword', () => {
    const items = [
      { title: '农事作业', category: '农事作业', description: '灌溉推荐', tags: ['灌溉'] },
      { title: '图表生成', category: '数据分析', description: '可视化图表', tags: ['图表'] },
      { title: '地块查询', category: '农事作业', description: '长势与气象', tags: ['气象'] },
    ]
    assert.deepEqual(extractCategories(items), ['农事作业', '数据分析'])
    assert.equal(filterMarketplaceItems(items, '农事作业', '').length, 2)
    assert.equal(filterMarketplaceItems(items, ALL_CATEGORY, '气象').length, 1)
    assert.equal(filterMarketplaceItems(items, '数据分析', '灌溉').length, 0)
  })

  it('matches installed catalog skills and MCP services cleanly', () => {
    const skillMatch = findInstalledCatalogSkill(
      { id: 'sono-mcp', skill_name: 'call-mcp-tools' },
      [{ id: 'cat-1', name: 'Call-MCP-Tools', created_at: '', updated_at: '', installations: [] }],
    )
    assert.equal(skillMatch?.id, 'cat-1')

    const mcpMatch = findInstalledMcpService(
      { name: 'SONO-MCP', title: 'SONO', url: 'https://mcp.example.com/mcp/' },
      [{ id: 'svc-1', name: 'other', description: '', enabled: true, transport_type: 'http-streamable', url: 'https://mcp.example.com/mcp' }],
    )
    assert.equal(mcpMatch?.id, 'svc-1')
  })

  it('builds official MCP create payloads with nested user inputs and optional auth cleanup', () => {
    const template: MarketplaceMCPItem = {
      id: 'sono-mcp',
      title: 'SONO MCP',
      name: 'SONO-MCP',
      description: 'desc',
      category: '农业',
      tags: [],
      featured: true,
      order: 1,
      transport_type: 'http-streamable',
      auth_config: { auth_type: 'bearer' },
      required_inputs: [
        { key: 'url', label: 'URL', required: true },
        { key: 'auth_config.token', label: 'Token', secret: true, required: false },
      ],
    }

    const withToken = buildMcpCreatePayload(template, {
      url: 'https://mcp.sono.test/mcp',
      'auth_config.token': 'secret-123',
    })
    assert.equal(withToken.url, 'https://mcp.sono.test/mcp')
    assert.equal(withToken.auth_config?.auth_type, 'bearer')
    assert.equal(withToken.auth_config?.token, 'secret-123')
    assert.equal(withToken.enabled, true)

    const withoutToken = buildMcpCreatePayload(template, {
      url: 'https://mcp.sono.test/mcp',
      'auth_config.token': '',
    })
    assert.equal(withoutToken.auth_config, undefined)
  })
})
