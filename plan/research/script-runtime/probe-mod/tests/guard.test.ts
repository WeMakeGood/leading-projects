import { expect, test } from 'claude-code/testing'

test('a subagent writing the list is refused with the way through', async ($, on) => {
  on('tool.call', () => ({ result: 'written' }))
  const r = await $.tool.call({ tool: 'Write', file_path: '/p/plan/TASKS.md', content: 'x', agentId: 'a1' })
  expect(r.deny).toContain('Way through')
})

test('the main session writing the list goes on', async ($, on) => {
  on('tool.call', () => ({ result: 'written' }))
  const r = await $.tool.call({ tool: 'Write', file_path: '/p/plan/TASKS.md', content: 'x' })
  expect(r.deny).toBeUndefined()
})

test('a subagent writing another file goes on', async ($, on) => {
  on('tool.call', () => ({ result: 'written' }))
  const r = await $.tool.call({ tool: 'Write', file_path: '/p/src/a.js', content: 'x', agentId: 'a1' })
  expect(r.deny).toBeUndefined()
})
