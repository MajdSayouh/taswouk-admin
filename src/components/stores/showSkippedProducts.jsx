import { Modal } from 'antd'

/**
 * Lists the products an operation left alone, each with the server's reason, so
 * nobody assumes every product changed.
 *
 * @param {string} title
 * @param {Array<{ id: number, name: string, reason: string }>} skipped
 */
export function showSkippedProducts(title, skipped) {
  if (!skipped.length) return
  Modal.warning({
    title,
    width: 560,
    content: (
      <ul className="max-h-80 list-disc space-y-1 overflow-auto ps-5">
        {skipped.map((row) => (
          <li key={row.id}>
            <strong>{row.name || `#${row.id}`}</strong> — {row.reason}
          </li>
        ))}
      </ul>
    ),
  })
}
