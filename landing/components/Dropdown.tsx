'use client'

import { useEffect, useRef, type ReactNode } from 'react'

type Props = { id?: string; className: string; children: ReactNode }

export default function Dropdown({ id, className, children }: Props) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const el = menu.current!
    function closeOutside(event: Event) {
      if (!el.contains(event.target as Node)) el.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [])

  return <details className={className} id={id} ref={menu} onClick={event => {
    if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.open = false
  }} onKeyDown={event => {
    if (event.key === 'Escape') {
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary')?.focus()
    }
  }}>
    {children}
  </details>
}
