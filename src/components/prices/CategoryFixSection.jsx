// Category fix-up inside the price-sheet import report.
// The backend groups rows rejected for an unknown category by the value written in the
// sheet, with spelling-based suggestions. The admin picks the right category once per
// value; the parent re-sends the same file with those choices and only those rows.
// Suggestions are never applied on their own — a click is the admin's decision.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select, Table, Tag } from 'antd'
import { Button } from '../ui/Button.jsx'

const ROWS_SHOWN = 6

/**
 * @param {{
 *   groups: { value: string, reason: string, rows: number[], suggestions: { id: number, path: string }[] }[]
 *   choices: { id: number, path: string }[]
 *   applying: boolean
 *   onApply: (fix: { categoryMap: Record<string, number>, rows: number[] }) => void
 * }} props
 */
export function CategoryFixSection({ groups, choices, applying, onApply }) {
  const { t } = useTranslation('pages')
  const [picked, setPicked] = useState(/** @type {Record<string, number>} */ ({}))

  const options = useMemo(
    () => choices.map((choice) => ({ value: choice.id, label: choice.path })),
    [choices],
  )
  const chosen = groups.filter((group) => picked[group.value] != null)
  const rowCount = chosen.reduce((sum, group) => sum + group.rows.length, 0)

  function pick(value, categoryId) {
    setPicked((prev) => {
      const next = { ...prev }
      if (categoryId == null) delete next[value]
      else next[value] = categoryId
      return next
    })
  }

  function apply() {
    onApply({
      categoryMap: Object.fromEntries(chosen.map((group) => [group.value, picked[group.value]])),
      rows: chosen.flatMap((group) => group.rows),
    })
  }

  const dataSource = groups.map((group) => ({ ...group, key: group.value }))

  return (
    <section className="mt-4 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
      <h3 className="mb-1 text-sm font-semibold text-slate-900">
        {t('stores.prices.fixTitle', { count: groups.length })}
      </h3>
      <p className="mb-3 text-xs text-slate-600">{t('stores.prices.fixHint')}</p>
      <Table
        rowKey="key"
        size="small"
        dataSource={dataSource}
        pagination={dataSource.length > 8 ? { pageSize: 8, showSizeChanger: false } : false}
        columns={[
          {
            title: t('stores.prices.fixColValue'),
            dataIndex: 'value',
            key: 'value',
            width: 170,
            render: (value) => <span className="font-medium text-slate-900 break-words">{value}</span>,
          },
          {
            title: t('stores.prices.fixColRows'),
            dataIndex: 'rows',
            key: 'rows',
            width: 120,
            render: (rows) => (
              <span className="tabular-nums text-xs text-slate-600">
                {rows.slice(0, ROWS_SHOWN).join('، ')}
                {rows.length > ROWS_SHOWN
                  ? ` ${t('stores.prices.fixRowsMore', { count: rows.length - ROWS_SHOWN })}`
                  : ''}
              </span>
            ),
          },
          {
            title: t('stores.prices.fixColChoice'),
            key: 'choice',
            render: (_, group) => (
              <div className="flex flex-col gap-1.5">
                {group.suggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-xs text-slate-600">
                    <span>{t('stores.prices.fixDidYouMean')}</span>
                    {group.suggestions.map((suggestion) => (
                      <Tag.CheckableTag
                        key={suggestion.id}
                        checked={picked[group.value] === suggestion.id}
                        onChange={(checked) => pick(group.value, checked ? suggestion.id : null)}
                        className="border border-slate-300"
                      >
                        {suggestion.path}
                      </Tag.CheckableTag>
                    ))}
                  </div>
                )}
                <Select
                  size="small"
                  showSearch
                  allowClear
                  optionFilterProp="label"
                  placeholder={t('stores.prices.fixPlaceholder')}
                  options={options}
                  value={picked[group.value]}
                  onChange={(categoryId) => pick(group.value, categoryId ?? null)}
                  className="w-full"
                  popupMatchSelectWidth={false}
                />
              </div>
            ),
          },
        ]}
      />
      <div className="mt-3 flex justify-end">
        <Button type="button" loading={applying} disabled={rowCount === 0} onClick={apply}>
          {t('stores.prices.fixApply', { count: rowCount })}
        </Button>
      </div>
    </section>
  )
}
