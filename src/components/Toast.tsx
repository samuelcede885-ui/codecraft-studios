export interface ToastMessage {
  tone: 'ok' | 'warn'
  text: string
}

interface Props {
  message: ToastMessage | null
  onOpenCart: () => void
}

/** Confirmación breve al añadir; no roba el foco ni bloquea la página. */
export function Toast({ message, onOpenCart }: Props) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {message && (
        <div className={`toast toast--${message.tone}`}>
          <span>{message.text}</span>
          <button type="button" className="link-btn link-btn--light" onClick={onOpenCart}>Ver selección</button>
        </div>
      )}
    </div>
  )
}
