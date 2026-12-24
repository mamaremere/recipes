interface Props {
  title: string
  detail?: string
  action?: { label: string; onClick: () => void }
  /** Shown inside a page, not as the whole screen. */
  inline?: boolean
}

/** A centred message for loading, empty and error states. */
export function StatusScreen({ title, detail, action, inline = false }: Props) {
  return (
    <div className={inline ? 'status status--inline' : 'status'} role="status">
      <p className="status__title">{title}</p>
      {detail && <p className="status__detail">{detail}</p>}
      {action && (
        <button type="button" className="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  )
}
