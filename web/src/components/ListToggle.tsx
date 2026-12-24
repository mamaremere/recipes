import { useState } from 'react'
import { useNavigate } from 'react-router'
import { addRecipeToList, putBackOnList, takeOffList, useShoppingList } from '../lib/list'
import { NOT_SAVED, useToast } from './Toast'

interface Props {
  recipeId: string
  title: string
  /** A full-width button on the recipe page, or a round one on a recipe card. */
  variant: 'button' | 'round'
}

/** Puts a recipe's ingredients on the shopping list, or takes them off again. */
export function ListToggle({ recipeId, title, variant }: Props) {
  const { view } = useShoppingList()
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const batchIds = (view?.recipes ?? []).filter((recipe) => recipe.recipeId === recipeId).map((recipe) => recipe.batchId)
  const onList = batchIds.length > 0

  async function toggle() {
    setBusy(true)
    try {
      if (onList) {
        const rowIds = await takeOffList({ batchIds })
        toast({
          message: `„${title}” nu mai este pe listă.`,
          action: { label: 'Anulează', run: () => void putBackOnList(rowIds).catch(() => toast(NOT_SAVED)) },
        })
      } else {
        await addRecipeToList(recipeId)
        toast({
          message: `„${title}” este pe listă.`,
          action: { label: 'Vezi lista', run: () => void navigate('/lista') },
        })
      }
    } catch {
      toast(NOT_SAVED)
    } finally {
      setBusy(false)
    }
  }

  if (variant === 'round') {
    return (
      <button
        type="button"
        className={onList ? 'round-toggle round-toggle--on' : 'round-toggle'}
        aria-pressed={onList}
        aria-label={onList ? `Scoate de pe listă: ${title}` : `Adaugă pe listă: ${title}`}
        disabled={busy || view === undefined}
        onClick={() => void toggle()}
      >
        <span aria-hidden="true">{onList ? '✓' : '+'}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      className={onList ? 'button button--wide' : 'button button--primary button--wide'}
      disabled={busy || view === undefined}
      onClick={() => void toggle()}
    >
      {onList ? '✓ Pe listă · Scoate' : 'Adaugă pe lista de cumpărături'}
    </button>
  )
}
