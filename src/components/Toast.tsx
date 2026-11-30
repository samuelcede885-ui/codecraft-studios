interface Props {
  message: string | null
  onOpenCart: () => void
}

/** Confirmación breve al añadir; no roba el foco ni bloquea la página. */
export function Toast({ message, onOpenCart }: Props) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {message && (
        <div className="toast">
          <span>{message}</span>
          <button type="button" className="link-btn link-btn--light" onClick={onOpenCart}>Ver selección</button>
        </div>
      )}
    </div>
  )
}
