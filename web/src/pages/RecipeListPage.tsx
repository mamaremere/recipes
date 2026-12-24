import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ListToggle } from '../components/ListToggle'
import { StatusScreen } from '../components/StatusScreen'
import { countOf, foldForSearch, formatSince } from '../lib/format'
import { useImports } from '../lib/imports'
import { useRecipeUses } from '../lib/recipeHistory'
import { RECIPE_ORDERS, readRecipeOrder, saveRecipeOrder, sortRecipes, type RecipeOrder } from '../lib/recipeOrder'
import { useRecipes, type RecipeSummary } from '../lib/recipes'
import { isMissingVideoThumbnail, youtubeId, youtubeThumbnail } from '../lib/youtube'

export function RecipeListPage() {
  const recipes = useRecipes()
  const { uses } = useRecipeUses()
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState(readRecipeOrder)
  // An import that was read and then forgotten would never become a recipe.
  const toReview = (useImports().data ?? []).filter((row) => row.status === 'ready').length

  const visible = useMemo(() => {
    const needle = foldForSearch(search.trim())
    const all = recipes.data ?? []
    const found = needle === '' ? all : all.filter((recipe) => foldForSearch(recipe.title).includes(needle))
    return sortRecipes(found, order, (id) => uses.get(id)?.lastAt)
  }, [recipes.data, search, order, uses])

  function chooseOrder(next: RecipeOrder) {
    setOrder(next)
    saveRecipeOrder(next)
  }

  if (recipes.isPending) return <StatusScreen title="Se încarcă rețetele…" inline />
  if (recipes.isError) {
    return (
      <StatusScreen
        title="Nu am putut încărca rețetele"
        detail="Verifică conexiunea la internet și încearcă din nou."
        action={{ label: 'Încearcă din nou', onClick: () => void recipes.refetch() }}
        inline
      />
    )
  }
  if (recipes.data.length === 0) return <StatusScreen title="Nu există încă nicio rețetă" inline />

  return (
    <>
      <div className="search-row">
        <input
          type="search"
          className="search"
          placeholder="Caută o rețetă"
          aria-label="Caută o rețetă"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Link to="/retete/import" className="search-row__add" aria-label="Adaugă o rețetă">
          +
        </Link>
      </div>
      {toReview > 0 && (
        <Link to="/retete/import" className="notice">
          {toReview === 1
            ? 'O rețetă importată așteaptă să fie verificată'
            : `${countOf(toReview, 'rețetă importată', 'rețete importate')} așteaptă să fie verificate`}{' '}
          ›
        </Link>
      )}
      <label className="sort">
        <span className="sort__label">Ordonează după</span>
        <select value={order} onChange={(event) => chooseOrder(event.target.value as RecipeOrder)}>
          {RECIPE_ORDERS.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      {visible.length === 0 ? (
        <StatusScreen title="Nicio rețetă găsită" detail={`Nimic nu se potrivește cu „${search.trim()}”.`} inline />
      ) : (
        <ul className="recipe-list">
          {visible.map((recipe) => (
            <li key={recipe.id}>
              <RecipeCard recipe={recipe} lastUsedAt={uses.get(recipe.id)?.lastAt} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function RecipeCard({ recipe, lastUsedAt }: { recipe: RecipeSummary; lastUsedAt: string | undefined }) {
  const videoId = youtubeId(recipe.video_url)
  const image = recipe.image_url ?? (videoId ? youtubeThumbnail(videoId, 'list') : null)
  // An image that fails, or that YouTube swapped for its "video removed" placeholder.
  const [broken, setBroken] = useState(false)

  return (
    <div className="recipe-card">
      <Link to={`/retete/${recipe.id}`} className="recipe-card__link">
        {image && !broken ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            onLoad={(event) => {
              if (isMissingVideoThumbnail(event.currentTarget)) setBroken(true)
            }}
            onError={() => setBroken(true)}
          />
        ) : (
          <span className="recipe-card__blank" aria-hidden="true" />
        )}
        <span className="recipe-card__text">
          <span className="recipe-card__title">{recipe.title}</span>
          {lastUsedAt && <span className="recipe-card__since">aleasă {formatSince(new Date(lastUsedAt))}</span>}
        </span>
      </Link>
      <ListToggle recipeId={recipe.id} title={recipe.title} variant="round" />
    </div>
  )
}
