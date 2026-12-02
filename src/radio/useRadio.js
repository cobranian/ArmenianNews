import { useEffect, useSyncExternalStore } from 'react'
import { engine, INITIAL_STATE } from './engine.js'

// L'état du moteur radio pour une vue React. Au prérendu (renderToString) et à
// l'hydratation, React lit `INITIAL_STATE` (troisième argument) : le HTML cuit
// ne dépend donc jamais de ce qui joue chez le visiteur, et le moteur n'est
// construit qu'au montage, quand React s'abonne.
const serverState = () => INITIAL_STATE

export function useRadio() {
  return useSyncExternalStore(engine.subscribe, engine.getState, serverState)
}

const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

// --- Spectrum visualizer ---
// Le spectre d'une vue (la console de /radio/, l'égaliseur de la barre), lu sur
// `engine.analyser()`. Pas de nœud — iPhone (élément nu), flux `plain`
// (CORS-less stations never feed the analyser), mouvement réduit — : le pouls
// calme du direct à la place d'un vrai spectre.
export function useSpectrum(canvasRef, { playing, plain, bars = 48, gap = 3 }) {
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx2d = canvas.getContext('2d')
    let width = 0
    let height = 0
    let raf = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      width = r.width
      height = r.height
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const accent = () => getComputedStyle(canvas).getPropertyValue('--apricot').trim() || '#f2a93b'
    const reduced = prefersReducedMotion()

    const draw = () => {
      ctx2d.clearRect(0, 0, width, height)
      const bw = (width - gap * (bars - 1)) / bars
      const col = accent()
      const analyser = engine.analyser()
      const spectral = !!analyser && playing && !reduced && !plain
      const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null
      if (spectral) analyser.getByteFrequencyData(data)

      for (let i = 0; i < bars; i++) {
        let v
        if (spectral) {
          // sample across the spectrum, weight the low-mids
          const idx = Math.floor((i / bars) * (data.length * 0.8))
          v = data[idx] / 255
        } else if (playing) {
          // live but no spectrum (reduced-motion or CORS-less): a calm pulse
          v = 0.28 + 0.12 * Math.sin(i * 0.6)
        } else {
          // idle baseline
          v = 0.06 + 0.05 * Math.sin(i * 0.5)
        }
        const bh = Math.max(2, v * height)
        const x = i * (bw + gap)
        const y = (height - bh) / 2
        ctx2d.fillStyle = col
        ctx2d.globalAlpha = playing ? 0.9 : 0.35
        ctx2d.fillRect(x, y, bw, bh)
      }
      raf = requestAnimationFrame(draw)
    }
    draw()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [canvasRef, playing, plain, bars, gap])
}
