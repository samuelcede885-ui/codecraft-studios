import { useState } from 'react'
import { resolveAsset, type Product } from '../lib/catalog'

/**
 * Imagen del producto. Si el recurso del manifiesto no está "ready", se dibuja
 * un volumen neutro identificado como MUESTRA (no representa un envase real).
 */
const SWATCHES = [
  { face: '#F8EACE', top: '#FEF9EE', side: '#E9D3A8', ink: '#4D1634' },
  { face: '#B3BA4E', top: '#C9CF79', side: '#959C36', ink: '#380C1E' },
  { face: '#202940', top: '#36405C', side: '#151B2C', ink: '#F8EACE' },
  { face: '#4D1634', top: '#6A2649', side: '#380C1E', ink: '#F8EACE' },
  { face: '#EFD9B4', top: '#F8EACE', side: '#D8BC8E', ink: '#380C1E' },
]

interface Props {
  product: Product
  index: number
  /** Contexto de uso: en el hero la imagen es decorativa. */
  decorative?: boolean
  priority?: boolean
  sizes?: string
}

export function ProductVisual({ product, index, decorative = false, priority = false, sizes }: Props) {
  const asset = resolveAsset(product.imageAssetId)
  // Recuerda qué src falló: si el recurso cambia, se vuelve a intentar una sola vez; no hay reintentos en bucle.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = asset.src !== null && failedSrc === asset.src
  if (asset.src && !failed) {
    return (
      <img
        onError={() => setFailedSrc(asset.src)}
        className="product-visual product-visual--photo"
        src={asset.src}
        alt={decorative ? '' : product.name}
        width={asset.width ?? 1600}
        height={asset.height ?? 1600}
        sizes={sizes}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        {...(priority ? { fetchpriority: 'high' } : {})}
      />
    )
  }
  const s = SWATCHES[index % SWATCHES.length]
  const num = String(index + 1).padStart(2, '0')
  // Error de carga de una foto real: mismo volumen neutro, con texto honesto y sin nombres de archivo.
  const label = failed
    ? `${product.name}: imagen no disponible`
    : `Imagen de muestra ${num}: fotografía pendiente${asset.expectedPath ? ` (${asset.expectedPath.split('/').pop()})` : ''}`
  const top = failed ? 'IMAGEN' : 'MUESTRA'
  const bottom = failed ? 'NO DISPONIBLE' : 'FOTO PENDIENTE'
  return (
    <svg
      className="product-visual product-visual--placeholder"
      viewBox="0 0 400 400"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : label}
      focusable="false"
    >
      {/* volumen genérico: cara superior, frontal y lateral */}
      <path d="M70 128 L250 92 L336 124 L156 162 Z" fill={s.top} />
      <path d="M70 128 L156 162 L156 334 L70 298 Z" fill={s.side} />
      <path d="M156 162 L336 124 L336 292 L156 334 Z" fill={s.face} />
      <path
        d="M176 178 L318 148 L318 280 L176 312 Z"
        fill="none"
        stroke={s.ink}
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeDasharray="7 7"
      />
      <g fill={s.ink} transform="matrix(1 -0.21 0 1 0 0)" fontFamily="DM Sans Variable, DM Sans, system-ui, sans-serif">
        <text x="196" y="262" fontSize="15" letterSpacing="4" fontWeight="700">{top}</text>
        <text x="194" y="318" fontSize="56" fontWeight="700" fontFamily="Fraunces Variable, Fraunces, Georgia, serif">{num}</text>
        <text x="196" y="346" fontSize="12" letterSpacing="1.5" opacity="0.8">{bottom}</text>
      </g>
    </svg>
  )
}
