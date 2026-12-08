import { HardHat, Package, ShieldCheck, Sparkles, Truck } from 'lucide-react'

export function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500 text-white shadow-sm">
              <HardHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                ByggKMA
              </h1>
              <p className="text-xs text-slate-500">
                KMA-plattform med Lager, Plock, AI-Granskning &amp; Ekonomi
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Arkitektur &amp; API-kontrakt redo
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <Package className="mb-3 h-5 w-5 text-slate-700" />
            <h2 className="font-semibold text-slate-900">Lager &amp; Plock</h2>
            <p className="mt-1 text-sm text-slate-600">
              Spårbar lagerbokföring, hyllplatser, reservationer och returer.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <Sparkles className="mb-3 h-5 w-5 text-amber-600" />
            <h2 className="font-semibold text-slate-900">Hybrid AI-Granskning</h2>
            <p className="mt-1 text-sm text-slate-600">
              Regelmotor + AI för tillbehör, dimensioner, miljöklassning och KMA.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <Truck className="mb-3 h-5 w-5 text-blue-600" />
            <h2 className="font-semibold text-slate-900">Transport &amp; Ekonomi</h2>
            <p className="mt-1 text-sm text-slate-600">
              Leveranskvittenser, projektbudget och Outbox-synk mot Fortnox.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
