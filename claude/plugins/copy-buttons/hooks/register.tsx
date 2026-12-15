import type { Register, RenderSurface } from 'claude-code'

import { annotate, COPY_HREF, extract } from './extract'
import type { Snip } from './extract'

const ICON = '⧉'
// Fenced code blocks: green on black, a dim header with the language.
const CODE_FG = 'greenBright'
const CODE_BG = 'black'
const CODE_DIM = 'gray'

export const register: Register = on => {
  // The main loop's last reply, for /snip. Module state: a reload clears it.
  let lastReply: Snip[] = []

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'snip',
      description:
        'Copy a code block, inline code or link from the last reply (no number: list them)',
      argumentHint: '[number]',
      immediate: true,
    })

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined && e.answer) {
      lastReply = extract(e.answer)
    }

    return next(e)
  })

  on('command.run', { command: 'snip' }, async ($, e) => {
    if (lastReply.length === 0) {
      return { text: 'Nothing to copy in the last reply.' }
    }

    const n = Number.parseInt(e.args.trim(), 10)
    if (!Number.isInteger(n)) {
      const list = lastReply.map((s, i) => `  ${i + 1}. [${s.kind}] ${s.label}`).join('\n')
      return { text: `Copyable items in the last reply (/snip <n>):\n${list}` }
    }

    const snip = lastReply[n - 1]
    if (!snip) {
      return { text: `No item ${n}; the last reply has ${lastReply.length}.` }
    }

    const done = await $.ui.copy({ text: snip.text })
    return {
      text: done.isCopied ? `Copied ${n}: ${snip.label}` : `Could not copy (${done.reason}).`,
    }
  })

  on(
    'ui.render',
    { component: 'AssistantMessage', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.isSummary) {
        return next(e)
      }

      const { parts, snips } = annotate(e.props.text, ICON)
      if (snips.length === 0) {
        return next(e)
      }

      const { Box, Button, Markdown, Text } = $.ui.resolve(e)

      const copy = async (n: number, surface: RenderSurface) => {
        const snip = snips[n]
        if (!snip) return
        const done = await $.ui.copy({ text: snip.text, surface })
        $.ui.toast(done.isCopied ? `Copied: ${snip.label}` : `Copy failed (${done.reason})`)
      }

      return (
        <Box flexDirection="row">
          <Box width={2} flexShrink={0}>
            <Text>{e.props.isFirstOfReply ? '⏺' : ' '}</Text>
          </Box>
          <Box flexDirection="column" flexGrow={1} flexShrink={1} rowGap={1}>
            {parts.map((part, i) =>
              part.kind === 'markdown' ? (
                <Markdown
                  key={`md-${i}`}
                  text={part.text}
                  pressableLinks={snips.map((_, n) => `${COPY_HREF}${n}`)}
                  onLinkPress={(link, press) =>
                    copy(Number(link.href.slice(COPY_HREF.length)), press.surface)
                  }
                />
              ) : (
                <Box
                  key={`code-${i}`}
                  flexDirection="column"
                  backgroundColor={CODE_BG}
                  paddingX={1}
                >
                  <Box flexDirection="row" justifyContent="space-between">
                    <Text color={CODE_DIM} backgroundColor={CODE_BG}>
                      {part.lang || 'code'}
                    </Text>
                    {part.snip >= 0 && (
                      <Button
                        key={`snip-${part.snip}`}
                        plain
                        onPress={press => copy(part.snip, press.surface)}
                      >
                        <Text color={CODE_DIM} backgroundColor={CODE_BG}>
                          {ICON} copy
                        </Text>
                      </Button>
                    )}
                  </Box>
                  <Text color={CODE_FG} backgroundColor={CODE_BG}>
                    {part.body}
                  </Text>
                </Box>
              ),
            )}
          </Box>
        </Box>
      )
    },
  )
}
