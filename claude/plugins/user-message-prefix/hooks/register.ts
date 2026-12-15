import type { Register } from 'claude-code'

export const register: Register = on => {
  on('ui.render', { component: 'UserMessage' }, ($, e, next) =>
    e.props.origin.kind === 'composer'
      ? next({ ...e, props: { ...e.props, text: `👤 ${e.props.text}` } })
      : next(e),
  )
}
