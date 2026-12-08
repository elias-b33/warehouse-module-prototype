import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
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
    if (!open) return
    if (projects.length > 0 && !projects.some((p) => p.id === projectId)) {
      setProjectId(projects[0].id)
    }
    if (activeArticles.length > 0 && selectedArticleId === 0) {
      setSelectedArticleId(activeArticles[0].id)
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
        `Klar för granskning (${pluralizeSv(created.items.length, 'rad', 'rader')}).`,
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
    <Drawer
      open={open}
      onClose={onClose}
      title="Ny plocklista"
      subtitle="Koppla materialbeställning till projekt och lägg till initiala rader"
      size="xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[5px] border border-[#CFD5D2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F2]"
          >
            Avbryt
          </button>
          <button
            type="submit"
            form="create-picklist-form"
            disabled={submitting || !projectId || !title.trim()}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#134E4A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0F3F3C] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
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
            <label className="block text-xs font-medium text-[#374151]">
              Byggprojekt *
            </label>
            <select
              required
              value={projectId}
              onChange={(e) => setProjectId(Number(e.target.value))}
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name} (
                  {ENVIRONMENT_TYPE_LABELS[p.environmentType]})
                </option>
              ))}
            </select>
            {selectedProject && (
              <p className="mt-1.5 text-[11px] text-[#6B7280]">
                KMA-krav: {selectedProject.kmaRequirements}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Önskat leveransdatum *
            </label>
            <input
              type="date"
              required
              value={neededByDate}
              onChange={(e) => setNeededByDate(e.target.value)}
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-2.5 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Benämning / Etapp *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="t.ex. Innerväggar plan 3 eller Markrör etapp 2"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151]">
              Leveransnotering (valfritt)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="t.ex. Lossas vid norra grinden före kl 07:00"
              className="mt-1 w-full rounded-[5px] border border-[#CFD5D2] px-3 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            />
          </div>
        </div>

        <div className="border-t border-[#E5E8E5] pt-4">
          <p className="text-xs font-semibold text-[#111827]">
            Initiala artikelrader
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B7280]">
            Fler artiklar kan läggas till eller justeras efter att plocklistan
            skapats.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={selectedArticleId}
              onChange={(e) => setSelectedArticleId(Number(e.target.value))}
              className="min-w-0 flex-1 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs text-[#111827] focus:border-[#134E4A] focus:outline-none"
            >
              {activeArticles.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.sku}] {a.name} — Ledigt:{' '}
                  {formatNumber(a.availableQuantity)} {a.unit} ·{' '}
                  {formatSek(a.unitPriceSek)} · Hylla {a.shelfLocation}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0.1"
              step="any"
              value={selectedQty}
              onChange={(e) => setSelectedQty(e.target.value)}
              className="w-24 rounded-[5px] border border-[#CFD5D2] bg-white px-2.5 py-2 text-xs text-[#111827] tabular-nums focus:border-[#134E4A] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center justify-center gap-1 rounded-[5px] border border-[#CFD5D2] bg-white px-3 py-2 text-xs font-medium whitespace-nowrap text-[#1F2937] hover:bg-[#F3F4F2]"
            >
              <Plus className="h-3.5 w-3.5" />
              Lägg till
            </button>
          </div>

          {lines.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-[5px] border border-[#D9DDD9]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D9DDD9] bg-[#F7F8F7] text-[11px] font-semibold text-[#4B5563]">
                  <tr>
                    <th className="px-3 py-2">Artikel</th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">
                      Antal
                    </th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">
                      Vikt
                    </th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">
                      Summa
                    </th>
                    <th className="w-8 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EBE8]">
                  {lines.map((line) => {
                    const art = articleById.get(line.articleId)
                    if (!art) return null
                    return (
                      <tr key={line.articleId}>
                        <td className="px-3 py-2">
                          <span className="font-mono text-[11.5px] text-[#4B5563]">
                            {art.sku}
                          </span>{' '}
                          <span className="font-medium text-[#111827]">
                            {art.name}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                          {formatNumber(line.requestedQuantity)} {art.unit}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap text-[#4B5563] tabular-nums">
                          {formatWeight(art.weightKg * line.requestedQuantity)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium whitespace-nowrap text-[#111827] tabular-nums">
                          {formatSek(art.unitPriceSek * line.requestedQuantity)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) =>
                                prev.filter(
                                  (l) => l.articleId !== line.articleId,
                                ),
                              )
                            }
                            className="rounded p-1 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div className="flex items-center justify-between border-t border-[#D9DDD9] bg-[#F7F8F7] px-3 py-2 text-xs tabular-nums">
                <span className="text-[#6B7280]">
                  {pluralizeSv(lines.length, 'rad', 'rader')}
                </span>
                <div className="flex items-center gap-4">
                  <span className="text-[#4B5563]">
                    Vikt:{' '}
                    <strong className="text-[#111827]">
                      {formatWeight(totals.weight)}
                    </strong>
                  </span>
                  <span className="font-semibold text-[#111827]">
                    Totalt: {formatSek(totals.cost)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>
    </Drawer>
  )
}
