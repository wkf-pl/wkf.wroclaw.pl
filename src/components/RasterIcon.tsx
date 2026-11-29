import type { CSSProperties, HTMLAttributes } from 'react'

import {
  getRasterIconURL,
  isFullColorRasterIcon,
  type RasterIconName,
  type RasterIconSize,
} from '@/modules/icons/icon-registry'

type RasterIconProperties = {
  name: RasterIconName
  size: RasterIconSize
} & Omit<HTMLAttributes<HTMLSpanElement>, 'children'>

export function RasterIcon({ className, name, size, style, ...properties }: RasterIconProperties) {
  const image = `url("${getRasterIconURL(name, size)}")`
  const iconStyle: CSSProperties = isFullColorRasterIcon(name)
    ? {
        ...style,
        backgroundColor: 'transparent',
        backgroundImage: image,
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'contain',
      }
    : { ...style, WebkitMaskImage: image, maskImage: image }

  return (
    <span
      aria-hidden="true"
      className={['rasterIcon', className].filter(Boolean).join(' ')}
      data-icon-name={name}
      data-icon-size={size}
      style={iconStyle}
      {...properties}
    />
  )
}
