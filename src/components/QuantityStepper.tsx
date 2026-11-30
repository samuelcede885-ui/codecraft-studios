interface Props {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  itemName: string
  labelledBy?: string
  /** En el carrito, bajar de 1 elimina la línea. */
  allowZero?: boolean
}

export function QuantityStepper({ value, min, max, onChange, itemName, labelledBy, allowZero = false }: Props) {
  const floor = allowZero ? 0 : min
  return (
    <div className="stepper" role="group" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : `Cantidad de ${itemName}`}>
      <button
        type="button"
        className="stepper__btn"
        onClick={() => onChange(Math.max(floor, value - 1))}
        disabled={value <= floor}
        aria-label={allowZero && value === 1 ? `Quitar ${itemName}` : `Disminuir cantidad de ${itemName}`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" /></svg>
      </button>
      <output className="stepper__value" aria-live="polite">{value}</output>
      <button
        type="button"
        className="stepper__btn"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Aumentar cantidad de ${itemName}`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
      </button>
    </div>
  )
}
