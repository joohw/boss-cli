'use client'

import { useEffect } from 'react'

export default function HomeMotion() {
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      let index = 0
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        if (!(target instanceof HTMLElement)) continue
        target.style.setProperty('--reveal-delay', Math.min(index++, 3) * 60 + 'ms')
        target.classList.add('home-reveal')
      }
    })
    document.querySelectorAll('.landing .examples, #start > *, #faq > *')
      .forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [])
  return null
}
