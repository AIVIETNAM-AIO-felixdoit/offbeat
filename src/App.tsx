import { useEffect, useState } from 'react'
import { Challenge } from './ui/Challenge.tsx'
import { Evidence } from './ui/Evidence.tsx'
import { Lab } from './ui/Lab.tsx'
import { Rhythm } from './ui/Rhythm.tsx'
import { Science } from './ui/Science.tsx'

const PAGES = [['lab', 'Lab'], ['challenge', 'Challenge'], ['rhythm', 'Rhythm'], ['evidence', 'Evidence'], ['science', 'Science']] as const
type Page = (typeof PAGES)[number][0]
const current = (): Page => PAGES.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'lab'

export function App() {
  const [page, setPage] = useState<Page>(current)
  const [tour, setTour] = useState(0)
  useEffect(() => {
    const go = () => {
      setPage(current())
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', go)
    return () => removeEventListener('hashchange', go)
  }, [])
  const play = () => {
    location.hash = 'lab'
    setPage('lab')
    setTour((t) => t + 1)
  }
  return (
    <>
      <header className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-8 gap-y-2 px-4 py-4 sm:px-6">
        <a href="#lab" className="flex items-center gap-2.5 font-display text-2xl font-extrabold tracking-tight text-ink no-underline">
          <img src="/favicon.svg" alt="" className="size-8" />Offbeat
        </a>
        <nav aria-label="Pages" className="order-3 -mx-2 flex w-full overflow-x-auto sm:order-none sm:w-auto">
          {PAGES.map(([id, name]) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined} className={`rounded-md px-2 py-1.5 text-[15px] font-semibold text-ink no-underline sm:text-base sm:px-3 ${page === id ? 'bg-slide' : 'hover:bg-slide/60'}`}>{name}</a>
          ))}
        </nav>
        <button className="btn ml-auto" onClick={play}>Play the tour</button>
      </header>
      <main>
        {page === 'lab' && <Lab tourKey={tour} onTourEnd={() => setTour(0)} />}
        {page === 'challenge' && <Challenge />}
        {page === 'rhythm' && <Rhythm />}
        {page === 'evidence' && <Evidence />}
        {page === 'science' && <Science />}
      </main>
    </>
  )
}
