import { Link, useParams } from 'react-router'
import { ListToggle } from '../components/ListToggle'
import { StatusScreen } from '../components/StatusScreen'
import { VideoEmbed, VideoGone } from '../components/VideoEmbed'
import { formatAmount, hostLabel, timesOf } from '../lib/format'
import { useRecipeUses } from '../lib/recipeHistory'
import { groupConsecutive, useRecipe, type RecipeIngredient } from '../lib/recipes'
import { youtubeId } from '../lib/youtube'

export function RecipePage() {
  const { id } = useParams()
  const query = useRecipe(id)

  if (query.isPending) return <StatusScreen title="Se încarcă rețeta…" inline />
  if (query.isError) {
    return (
      <StatusScreen
        title="Nu am putut încărca rețeta"
        detail="Verifică conexiunea la internet și încearcă din nou."
        action={{ label: 'Încearcă din nou', onClick: () => void query.refetch() }}
        inline
      />
    )
  }
  const recipe = query.data
  if (recipe === null) return <StatusScreen title="Rețeta nu există" inline />

  const videoId = youtubeId(recipe.video_url)
  // The source is a YouTube video, but there is no video to play: it was removed.
  const videoWasRemoved = videoId === null && youtubeId(recipe.source_url) !== null
  const ingredientGroups = groupConsecutive(recipe.ingredients, (line) => line.group_label)
  const stepGroups = groupConsecutive(
    recipe.steps.map((step, index) => ({ ...step, number: index + 1 })),
    (step) => step.group,
  )

  return (
    <article className="recipe">
      <div className="recipe__top">
        <Link to="/" className="back-link">
          ‹ Toate rețetele
        </Link>
        <Link to={`/retete/${recipe.id}/editeaza`} className="back-link">
          Editează
        </Link>
      </div>
      <h1>{recipe.title}</h1>

      <p className="recipe__meta">
        {recipe.source_url && (
          <span>
            Sursă:{' '}
            <a href={recipe.source_url} target="_blank" rel="noreferrer">
              {recipe.source_name ?? hostLabel(recipe.source_url)}
            </a>
          </span>
        )}
        {recipe.servings !== null && <span>{recipe.servings} porții</span>}
      </p>

      {videoId && <VideoEmbed videoId={videoId} title={recipe.title} />}
      {videoWasRemoved && <VideoGone />}
      {!videoId && recipe.image_url && <img className="recipe__image" src={recipe.image_url} alt="" />}

      {recipe.description && <p className="recipe__description">{recipe.description}</p>}

      <div className="recipe__actions">
        <ListToggle recipeId={recipe.id} title={recipe.title} variant="button" />
        <LastUse recipeId={recipe.id} />
      </div>

      <section aria-labelledby="ingrediente">
        <h2 id="ingrediente">Ingrediente</h2>
        {ingredientGroups.map((group, index) => (
          <div key={index}>
            {group.label && <h3>{group.label}</h3>}
            <ul className="ingredients">
              {group.items.map((line) => (
                <IngredientLine key={line.id} line={line} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="preparare">
        <h2 id="preparare">Mod de preparare</h2>
        {stepGroups.map((group, index) => (
          <div key={index}>
            {group.label && <h3>{group.label}</h3>}
            <ol className="steps" start={group.items[0]?.number}>
              {group.items.map((step) => (
                <li key={step.number} value={step.number}>
                  {step.text}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </article>
  )
}

const dayFormat = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })

/** When the recipe was last on a finished shopping list. */
function LastUse({ recipeId }: { recipeId: string }) {
  const { uses, loaded } = useRecipeUses()
  if (!loaded) return null
  const use = uses.get(recipeId)
  if (!use) return <p className="recipe__uses">Încă nu a fost pe o listă încheiată.</p>
  return (
    <p className="recipe__uses">
      Ultima dată pe listă: {dayFormat.format(new Date(use.lastAt))}
      {use.times > 1 && ` · ${timesOf(use.times)}`}
    </p>
  )
}

function IngredientLine({ line }: { line: RecipeIngredient }) {
  const amount = formatAmount(line.quantity, line.unit)
  return (
    <li>
      <span className="ingredients__name">
        {line.ingredient.name}
        {line.note && <span className="ingredients__note"> · {line.note}</span>}
      </span>
      {amount && <span className="ingredients__amount">{amount}</span>}
    </li>
  )
}
