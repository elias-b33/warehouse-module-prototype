import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/ToastProvider'
import { api } from '../../lib/api'
import {
  ENVIRONMENT_TYPE_LABELS,
  formatNumber,
  formatSek,
  formatWeight,
  getErrorMessage,
  toDateInputValue,
} from '../../lib/format'
import type {
  ArticleDto,
  PicklistDetailDto,
  ProjectListItemDto,
} from '../../types/api'

interface DraftLine {
  articleId: number
  requestedQuantity: number
  notes: string
}

interface CreatePicklistModalProps {
  open: boolean
  onClose: () => void
  projects: ProjectListItemDto[]
  articles: ArticleDto[]
  operatorName: string
  onCreated: (created: PicklistDetailDto) => void
}

export function CreatePicklistModal({
  open,
  onClose,
  projects,
  articles,
  operatorName,
  onCreated,
}: CreatePicklistModalProps) {
  const toast = useToast()

  const [projectId, setProjectId] = useState<number>(projects[0]?.id ?? 0)
  const [title, setTitle] = useState('')
  const [neededByDate, setNeededByDate] = useState(toDateInputValue())
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [selectedArticleId, setSelectedArticleId] = useState<number>(0)
  const [selectedQty, setSelectedQty] = useState<string>('10')
  const [submitting, setSubmitting] = useState(false)

  const activeArticles = useMemo(
    () => articles.filter((a) => a.isActive),
    [articles],
  )

  useEffect(() => {
    if (open) {
      if (projects.length > 0 && !projects.some((p) => p.id === projectId)) {
        setProjectId(projects[0].id)
      }
      if (activeArticles.length > 0 && selectedArticleId === 0) {
        setSelectedArticleId(activeArticles[0].id)
      }
    }
  }, [open, projects, projectId, activeArticles, selectedArticleId])

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId],
  )

  const articleById = useMemo(() => {
    const map = new Map<number, ArticleDto>()
    for (const a of activeArticles) map.set(a.id, a)
    return map
  }, [activeArticles])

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

  const handleAddLine = () => {
    const qty = Number(selectedQty)
    if (!selectedArticleId || !Number.isFinite(qty) || qty <= 0) return
    setLines((prev) => {
      const existing = prev.find((l) => l.articleId === selectedArticleId)
      if (existing) {
        return prev.map((l) =>
          l.articleId === selectedArticleId
            ? { ...l, requestedQuantity: l.requestedQuantity + qty }
            : l,
        )
      }
      return [
        ...prev,
        { articleId: selectedArticleId, requestedQuantity: qty, notes: '' },
      ]
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!projectId || !title.trim()) return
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
          notes: l.notes.trim() || null,
        })),
      })
      toast.success(
        `Plocklista ${created.picklistNumber} skapad`,
        `Klar för AI-granskning (${created.items.length} artikelrader).`,
      )
      setTitle('')
      setNotes('')
      setLines([])
      onCreated(created)
      onClose()
    } catch (err) {
      toast.error('Kunde inte skapa plocklista', getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Skapa ny plocklista"
      subtitle="Koppla materialbeställning till projekt och lägg till initiala artikelrader"
      size="xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Avbryt
          </button>
          <button
            type="submit"
            form="create-picklist-form"
            disabled={submitting || !projectId || !title.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Skapar…' : 'Skapa plocklista'}
          </button>
        </>
      }
    >
      <form
        id="create-picklist-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Byggprojekt *
            </label>
            <select
              required
              value={projectId}
              onChange={(e) => setProjectId(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name} ({ENVIRONMENT_TYPE_LABELS[p.environmentType]})
                </option>
              ))}
            </select>
            {selectedProject && (
              <p className="mt-1 text-[11px] text-slate-500">
                KMA-krav: {selectedProject.kmaRequirements}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Önskat leveransdatum *
            </label>
            <input
              type="date"
              required
              value={neededByDate}
              onChange={(e) => setNeededByDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Benämning / Etapp *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="t.ex. Innerväggar plan 3 eller Markrör etapp 2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Leveransnotering (valfritt)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="t.ex. Lossas vid norra grinden före kl 07:00"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Add Initial Articles */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-semibold text-slate-800">
            Lägg till artiklar (du kan även lägga till fler efteråt)
          </p>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <select
              value={selectedArticleId}
              onChange={(e) => setSelectedArticleId(Number(e.target.value))}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
            >
              {activeArticles.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.sku}] {a.name} — Ledigt: {formatNumber(a.availableQuantity)}{' '}
                  {a.unit} · {formatSek(a.unitPriceSek)} · Hylla {a.shelfLocation}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0.1"
              step="any"
              value={selectedQty}
              onChange={(e) => setSelectedQty(e.target.value)}
              className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Lägg till rad
            </button>
          </div>

          {lines.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Artikel</th>
                    <th className="px-3 py-2 text-right">Antal</th>
                    <th className="px-3 py-2 text-right">Vikt</th>
                    <th className="px-3 py-2 text-right">Summa</th>
                    <th className="px-3 py-2 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line) => {
                    const art = articleById.get(line.articleId)
                    if (!art) return null
                    return (
                      <tr key={line.articleId}>
                        <td className="px-3 py-2">
                          <span className="font-mono font-semibold text-slate-700">
                            {art.sku}
                          </span>{' '}
                          <span className="text-slate-900">{art.name}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNumber(line.requestedQuantity)} {art.unit}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {formatWeight(art.weightKg * line.requestedQuantity)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                          {formatSek(art.unitPriceSek * line.requestedQuantity)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) =>
                                prev.filter((l) => l.articleId !== line.articleId),
                              )
                            }
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums">
                <span className="text-slate-600">{lines.length} rader valda</span>
                <div className="flex items-center gap-4">
                  <span className="text-slate-700">
                    Totalvikt: {formatWeight(totals.weight)}
                  </span>
                  <span className="text-slate-900">
                    Totalkostnad: {formatSek(totals.cost)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>
    </Modal>
  )
}
