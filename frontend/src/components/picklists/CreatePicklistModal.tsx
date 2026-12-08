import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Drawer } from '../ui/Drawer'
import { useToast } from '../ui/ToastProvider'
import { api } from '../../lib/api'
import {
  ENVIRONMENT_TYPE_LABELS,
  formatNumber,
  formatSek,
  formatWeight,
  getErrorMessage,
  pluralizeSv,
  toDateInputValue,
} from '../../lib/format'
import type {
  ArticleDto,
  PicklistDetailDto,
  ProjectListItemDto,
} from '../../types/api'
import { btnPrimary, btnSecondary, focusRing, inputBase } from './picklistStyles'

interface DraftLine {
  articleId: number
  requestedQuantity: number
}

interface CreatePicklistModalProps {
  /** Render only while open — the form starts fresh every time. */
  onClose: () => void
  projects: ProjectListItemDto[]
  articles: ArticleDto[]
  operatorName: string
  /** Preselect this project (e.g. when opened from a project page) */
  initialProjectId?: number
  onCreated: (created: PicklistDetailDto) => void
}

export function CreatePicklistModal({
  onClose,
  projects,
  articles,
  operatorName,
  initialProjectId,
  onCreated,
}: CreatePicklistModalProps) {
  const toast = useToast()

  // null = "not chosen yet" → falls back to the preselected/first project once projects are loaded
  const [chosenProjectId, setChosenProjectId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [neededByDate, setNeededByDate] = useState(toDateInputValue())
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [chosenArticleId, setChosenArticleId] = useState<number | null>(null)
  const [selectedQty, setSelectedQty] = useState<string>('1')
  const [submitting, setSubmitting] = useState(false)
  const [triedSubmit, setTriedSubmit] = useState(false)

  const activeArticles = useMemo(
    () =>
      articles
        .filter((a) => a.isActive)
        .sort((a, b) => a.category.localeCompare(b.category, 'sv') || a.name.localeCompare(b.name, 'sv')),
    [articles],
  )

  const articlesByCategory = useMemo(() => {
    const groups = new Map<string, ArticleDto[]>()
    for (const a of activeArticles) {
      const list = groups.get(a.category) ?? []
      list.push(a)
      groups.set(a.category, list)
    }
    return [...groups.entries()]
  }, [activeArticles])

  const projectId =
    chosenProjectId ??
    (initialProjectId !== undefined && projects.some((p) => p.id === initialProjectId)
      ? initialProjectId
      : (projects[0]?.id ?? 0))
  const selectedArticleId = chosenArticleId ?? activeArticles[0]?.id ?? 0

  const selectedProject = projects.find((p) => p.id === projectId) ?? null

  const articleById = useMemo(() => {
    const map = new Map<number, ArticleDto>()
    for (const a of activeArticles) map.set(a.id, a)
    return map
  }, [activeArticles])

  const selectedArticle = articleById.get(selectedArticleId) ?? null

  const totals = useMemo(() => {
    let cost = 0
    let weight = 0
    for (const line of lines) {
      const art = articleById.get(line.articleId)
      if (!art) continue
      cost += art.unitPriceSek * line.requestedQuantity
      weight += art.weightKg * line.requestedQuantity
    }
    return { cost, weight }
  }, [lines, articleById])

  const qtyNumber = Number(selectedQty)
  const qtyValid = Number.isFinite(qtyNumber) && qtyNumber > 0
  const titleMissing = !title.trim()

  const handleAddLine = () => {
    if (!selectedArticleId || !qtyValid) return
    setLines((prev) => {
      const existing = prev.find((l) => l.articleId === selectedArticleId)
      if (existing) {
        return prev.map((l) =>
          l.articleId === selectedArticleId
            ? { ...l, requestedQuantity: l.requestedQuantity + qtyNumber }
            : l,
        )
      }
      return [...prev, { articleId: selectedArticleId, requestedQuantity: qtyNumber }]
    })
    setSelectedQty('1')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTriedSubmit(true)
    if (!projectId || titleMissing) return
    setSubmitting(true)
    try {
      const isoDate = new Date(`${neededByDate}T06:00:00Z`).toISOString()
      const created = await api.createPicklist({
        projectId,
        title: title.trim(),
        createdBy: operatorName,
        neededByDate: isoDate,
        notes: notes.trim() || null,
        items: lines.map((l) => ({
          articleId: l.articleId,
          requestedQuantity: l.requestedQuantity,
          notes: null,
        })),
      })
      toast.success(
        `Plocklista ${created.picklistNumber} skapad`,
        created.items.length > 0
          ? `${pluralizeSv(created.items.length, 'rad', 'rader')}. Nästa steg: kontrollera listan.`
          : 'Lägg till material på listan för att komma igång.',
      )
      onCreated(created)
      onClose()
    } catch (err) {
      toast.error('Plocklistan kunde inte skapas', getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const labelCls = 'block text-xs font-medium text-[#374151]'

  return (
    <Drawer
      open
      onClose={submitting ? () => undefined : onClose}
      title="Ny plocklista"
      subtitle="Beställ material från lagret till ett projekt"
      size="xl"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
          <button type="button" onClick={onClose} disabled={submitting} className={btnSecondary}>
            Avbryt
          </button>
          <button
            type="submit"
            form="create-picklist-form"
            disabled={submitting || !projectId}
            className={btnPrimary}
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {submitting ? 'Skapar…' : 'Skapa plocklista'}
          </button>
        </div>
      }
    >
      <form
        id="create-picklist-form"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="create-project" className={labelCls}>
              Projekt *
            </label>
            {projects.length === 0 ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[#4B5563]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Hämtar projekt…
              </p>
            ) : (
              <select
                id="create-project"
                required
                value={projectId}
                onChange={(e) => setChosenProjectId(Number(e.target.value))}
                className={`mt-1 h-9 w-full px-2.5 ${inputBase}`}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name} ({ENVIRONMENT_TYPE_LABELS[p.environmentType]})
                  </option>
                ))}
              </select>
            )}
            {selectedProject?.kmaRequirements && (
              <p className="mt-1.5 text-[11px] text-[#4B5563]">
                <span className="font-medium">Projektets KMA-krav:</span>{' '}
                {selectedProject.kmaRequirements}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="create-date" className={labelCls}>
              Behövs på plats *
            </label>
            <input
              id="create-date"
              type="date"
              required
              value={neededByDate}
              onChange={(e) => setNeededByDate(e.target.value)}
              className={`mt-1 h-9 w-full px-2.5 ${inputBase}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="create-title" className={labelCls}>
              Vad gäller beställningen? *
            </label>
            <input
              id="create-title"
              type="text"
              required
              value={title}
              aria-invalid={triedSubmit && titleMissing}
              aria-describedby={triedSubmit && titleMissing ? 'create-title-err' : undefined}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="t.ex. Innerväggar plan 3"
              className={`mt-1 h-9 w-full px-3 ${inputBase} ${
                triedSubmit && titleMissing ? 'border-[#B91C1C]' : ''
              }`}
            />
            {triedSubmit && titleMissing && (
              <p id="create-title-err" className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                Skriv en kort beskrivning så att lagret vet vad listan gäller.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="create-notes" className={labelCls}>
              Leveransinstruktion (valfritt)
            </label>
            <input
              id="create-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="t.ex. Lossas vid norra grinden före kl 07"
              className={`mt-1 h-9 w-full px-3 ${inputBase}`}
            />
          </div>
        </div>

        <fieldset className="border-t border-[#E5E8E5] pt-4">
          <legend className="text-xs font-semibold text-[#111827]">
            Material (valfritt nu)
          </legend>
          <p className="mt-0.5 text-[11px] text-[#4B5563]">
            Du kan också lägga till och ändra material efter att listan skapats.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="create-article" className="sr-only">
              Artikel
            </label>
            <select
              id="create-article"
              value={selectedArticleId}
              onChange={(e) => setChosenArticleId(Number(e.target.value))}
              className={`h-9 min-w-0 flex-1 px-2.5 ${inputBase}`}
            >
              {articlesByCategory.map(([category, list]) => (
                <optgroup key={category} label={category}>
                  {list.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.sku}) — {formatNumber(a.availableQuantity)} {a.unit} ledigt
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <label htmlFor="create-qty" className="sr-only">
                Antal
              </label>
              <input
                id="create-qty"
                type="number"
                min="0.01"
                step="any"
                value={selectedQty}
                onChange={(e) => setSelectedQty(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddLine()
                  }
                }}
                className={`h-9 w-20 px-2.5 text-right tabular-nums ${inputBase}`}
              />
              <span className="w-8 text-xs text-[#4B5563]">{selectedArticle?.unit ?? 'st'}</span>
              <button
                type="button"
                onClick={handleAddLine}
                disabled={!qtyValid || !selectedArticleId}
                className={btnSecondary}
              >
                <Plus className="h-3.5 w-3.5" />
                Lägg till
              </button>
            </div>
          </div>
          {selectedArticle && (
            <p className="mt-1.5 text-[11px] text-[#4B5563] tabular-nums">
              Hylla {selectedArticle.shelfLocation} · {formatSek(selectedArticle.unitPriceSek)}/
              {selectedArticle.unit} · {formatNumber(selectedArticle.availableQuantity)}{' '}
              {selectedArticle.unit} ledigt i lager
            </p>
          )}

          {lines.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-[5px] border border-[#D9DDD9]">
              <ul className="divide-y divide-[#E8EBE8]">
                {lines.map((line) => {
                  const art = articleById.get(line.articleId)
                  if (!art) return null
                  const short = line.requestedQuantity > art.availableQuantity
                  return (
                    <li
                      key={line.articleId}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#111827]">{art.name}</p>
                        <p className="text-[11px] text-[#4B5563] tabular-nums">
                          <span className="font-mono">{art.sku}</span> ·{' '}
                          {formatWeight(art.weightKg * line.requestedQuantity)}
                          {short && (
                            <span className="font-medium text-[#B45309]">
                              {' '}
                              · bara {formatNumber(art.availableQuantity)} {art.unit} ledigt
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 tabular-nums">
                        <span className="font-medium">
                          {formatNumber(line.requestedQuantity)} {art.unit}
                        </span>
                        <span className="hidden w-20 text-right text-[#111827] sm:inline">
                          {formatSek(art.unitPriceSek * line.requestedQuantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((l) => l.articleId !== line.articleId))
                          }
                          aria-label={`Ta bort ${art.name}`}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded text-[#6B7280] hover:bg-[#FEF2F2] hover:text-[#B91C1C] ${focusRing}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D9DDD9] bg-[#F7F8F7] px-3 py-2 text-xs tabular-nums">
                <span className="text-[#4B5563]">{pluralizeSv(lines.length, 'rad', 'rader')}</span>
                <span className="text-[#374151]">
                  {formatWeight(totals.weight)} ·{' '}
                  <strong className="text-[#111827]">{formatSek(totals.cost)}</strong>
                </span>
              </div>
            </div>
          )}
        </fieldset>
      </form>
    </Drawer>
  )
}
