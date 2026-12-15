import { expect, test } from 'claude-code/testing'

import { annotate, extract } from './extract'

const REPLY = [
  'Run `npm install` first, then see [the docs](https://example.com/docs).',
  '',
  '```bash',
  'tmux set -g mouse on',
  'tmux source ~/.tmux.conf',
  '```',
  '',
  'Also https://github.com/foo/bar. And `npm install` again.',
].join('\n')

const MESSAGE = (text: string) =>
  ({
    plugin: 'copy-buttons',
    component: 'AssistantMessage',
    requestId: 'msg-1',
    surface: 'terminal',
    props: { text, isFirstOfReply: true },
  }) as const

test('extract finds code, links and inline code in order, deduped', () => {
  const snips = extract(REPLY)
  expect(snips.map(s => s.kind)).toEqual(['inline', 'link', 'code', 'link'])
  expect(snips[0]?.text).toBe('npm install')
  expect(snips[1]?.text).toBe('https://example.com/docs')
  expect(snips[2]?.text).toBe('tmux set -g mouse on\ntmux source ~/.tmux.conf')
  expect(snips[2]?.label).toBe('bash (2 lines)')
  expect(snips[3]?.text).toBe('https://github.com/foo/bar')
})

test('annotate splits out code blocks and marks the prose', () => {
  const { parts, snips } = annotate(REPLY)
  expect(snips.length).toBe(4)
  expect(parts.map(p => p.kind)).toEqual(['markdown', 'code', 'markdown'])
  const [before, code, after] = parts
  expect(code).toEqual({
    kind: 'code',
    lang: 'bash',
    body: 'tmux set -g mouse on\ntmux source ~/.tmux.conf',
    snip: 2,
  })
  expect(before?.kind === 'markdown' && before.text).toBe(
    'Run `npm install` [⧉](http://c/0) first, then see ' +
      '[the docs](https://example.com/docs) [⧉](http://c/1).',
  )
  expect(after?.kind === 'markdown' && after.text).toBe(
    'Also https://github.com/foo/bar [⧉](http://c/3). ' +
      'And `npm install` [⧉](http://c/0) again.',
  )
})

test('the code block button and the prose markers copy their snippets', async ($, on) => {
  const copied: string[] = []
  on('ui.copy', (_, e) => {
    copied.push(e.text)
    return { value: { isCopied: true } }
  })
  on('ui.toast', () => ({ value: undefined }))

  const ui = await $.ui.mount(MESSAGE(REPLY))
  await ui.press({ key: 'snip-2' })
  await ui.press({ key: 'md-2', link: { href: 'http://c/3' } })
  expect(copied).toEqual([
    'tmux set -g mouse on\ntmux source ~/.tmux.conf',
    'https://github.com/foo/bar',
  ])
  await ui.unmount()
})

test('a reply with nothing to copy draws as the engine does', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await $.ui.mount(MESSAGE('Just prose here.'))
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeDefined()
  expect(await ui.find({ key: 'md-0' })).toBeUndefined()
  await ui.unmount()
})
