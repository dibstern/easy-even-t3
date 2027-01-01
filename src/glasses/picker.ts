import { describe, fields, sameChoice, type Profile } from '../choices'
import type { NewThreadSettings } from '../settings'
import type { ServerConfig } from '../t3/serverConfig'
import type { ProjectShell } from '../t3/types'
import { fitWidth, wrapWidth } from './font'
import { FULL_W } from './screens'

export class Picker {
  row = 0
  option: number | null = null
  review: { pick: Profile; task: string } | null = null
  private scroll = 0
  constructor(
    public config: ServerConfig,
    public pick: Profile,
    readonly editing = false,
  ) {}

  private rows(s: NewThreadSettings, projects: ProjectShell[]) {
    const choices = fields(this.pick, this.config, projects, s, this.editing)
    if (this.editing) return [...choices, { label: 'Apply to thread', value: '', options: [] }]
    const favourites = s.favourites.filter((p) => p.machineId === this.pick.machineId)
    return [
      ...choices,
      {
        label: 'Favourites',
        value: String(favourites.length),
        options: favourites.map((p) => ({
          label: describe(p, projects, this.config) + ' · ' + p.runtimeMode,
          pick: p,
          active: sameChoice(p, this.pick),
        })),
      },
      {
        label: favourites.some((p) => sameChoice(p, this.pick)) ? 'Remove favourite' : 'Save favourite',
        value: '',
        options: [],
      },
    ]
  }

  view(s: NewThreadSettings, projects: ProjectShell[]) {
    const rows = this.rows(s, projects)
    const field = rows[this.row]
    const lines =
      this.option === null
        ? rows.map((x) => x.label + (x.value ? '   ' + x.value : ''))
        : field.options.map((o) => (o.active ? '✓ ' : '') + o.label)
    if (this.review) {
      const p = this.review.pick
      const details = fields(p, this.config, projects, s).flatMap((x) =>
        wrapWidth(x.label + '   ' + x.value, FULL_W - 8),
      )
      const text = [...details, ...wrapWidth(this.review.task || 'Save settings, then hold to speak.', FULL_W - 8)]
      this.scroll = Math.min(this.scroll, Math.max(0, text.length - 7))
      return {
        body: text.slice(this.scroll, this.scroll + 7),
        title: 'Review settings',
        hint: 'Tap: ' + (this.review.task ? 'launch' : 'save') + ' · swipe: read · 2x: cancel',
      }
    }
    const index = this.option ?? this.row
    const top = Math.max(0, Math.min(index - 3, lines.length - 7))
    const title =
      this.option === null
        ? this.editing
          ? 'Edit thread'
          : 'New thread'
        : field.label + '   ' + (index + 1) + '/' + lines.length
    const hint =
      this.option !== null
        ? 'Swipe · tap to choose · 2x back'
        : this.editing
          ? 'Tap: edit · Apply to save · 2x cancel'
          : 'Swipe · tap to edit · hold to talk'
    return {
      title,
      hint,
      body: lines
        .slice(top, top + 7)
        .map((line, i) => fitWidth((top + i === index ? '▶ ' : '   ') + line, FULL_W - 8)),
    }
  }
  move(delta: number, s: NewThreadSettings, projects: ProjectShell[]) {
    if (this.review) {
      this.scroll = Math.max(0, this.scroll + delta)
      return
    }
    const rows = this.rows(s, projects)
    if (this.option === null) this.row = Math.max(0, Math.min(rows.length - 1, this.row + delta))
    else this.option = Math.max(0, Math.min(rows[this.row].options.length - 1, this.option + delta))
  }
  back() {
    if (this.review) {
      this.review = null
      this.scroll = 0
      return true
    }
    if (this.option !== null) {
      this.option = null
      return true
    }
    return false
  }
  tap(s: NewThreadSettings, projects: ProjectShell[]) {
    const field = this.rows(s, projects)[this.row]
    if (this.option !== null) {
      const item = field.options[this.option]
      this.option = null
      if (!item) throw Error('List changed. Choose again.')
      if (!this.editing && (item.pick.runtimeMode !== this.pick.runtimeMode || field.label === 'Permissions')) {
        this.review = { pick: item.pick, task: '' }
        return 'review'
      }
      this.pick = item.pick
      return 'choose'
    }
    if (field.options.length) {
      this.option = Math.max(
        0,
        field.options.findIndex((x) => x.active),
      )
      return 'open'
    }
    if (field.label === 'Apply to thread') return 'apply'
    if (field.label.endsWith(' favourite')) return 'star'
    if (field.label === 'Favourites') throw Error('Save a favourite first.')
    throw Error('No choices for this model.')
  }
}
