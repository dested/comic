import { Link } from 'react-router'
import { modelName, thumbUrl, type ComicCardData } from './types'
import { VoteButton } from './vote-button'

/** A gallery card: the comic's top rows, its title and prompt, and the vote. */
export function ComicCard({ comic }: { comic: ComicCardData }) {
  return (
    <article className="flex flex-col border-2 border-foreground bg-background">
      <Link to={`/c/${comic.id}`} className="block border-b-2 border-foreground bg-white" aria-label={comic.title}>
        <img src={thumbUrl(comic.id)} alt="" loading="lazy" className="aspect-[740/440] w-full object-contain object-top" />
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <Link to={`/c/${comic.id}`} className="font-display text-xl uppercase leading-tight tracking-wide hover:underline">
          {comic.title}
        </Link>
        <p className="line-clamp-2 text-sm text-muted-foreground">{comic.source === 'house' && comic.id === 'ceiling' ? 'By Sal, with Claude' : `“${comic.prompt}”`}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <VoteButton id={comic.id} votes={comic.votes} voted={comic.voted} />
          <span className="text-xs text-muted-foreground">{modelName(comic.model)}</span>
        </div>
      </div>
    </article>
  )
}
