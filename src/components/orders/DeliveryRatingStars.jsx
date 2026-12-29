import { Rate } from 'antd'

/**
 * One delivery's stars and, under them, what the customer wrote.
 * @param {{ rating: number, comment?: string, label?: string }} props
 */
export function DeliveryRatingStars({ rating, comment = '', label = '' }) {
  return (
    <div>
      <span className="inline-flex flex-wrap items-center gap-2">
        {label ? <bdi>{label}</bdi> : null}
        <Rate disabled value={rating} className="!text-base" />
        <span className="tabular-nums text-slate-500" dir="ltr">
          {rating}/5
        </span>
      </span>
      {comment ? (
        <p className="mt-1 whitespace-pre-wrap break-words text-slate-700" dir="auto">
          {comment}
        </p>
      ) : null}
    </div>
  )
}
