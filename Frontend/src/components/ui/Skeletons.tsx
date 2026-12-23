function ShimmerBlock({ className }: { className: string }) {
  return <div className={`gr-skeleton rounded bg-surface-container-low ${className}`} aria-hidden="true" />;
}

export function PageFallbackSkeleton() {
  return (
    <div className="min-h-[60vh] max-w-6xl mx-auto px-4 sm:px-page-margin py-10 flex flex-col gap-6" role="status" aria-label="Memuat halaman">
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-32" />
        <ShimmerBlock className="h-9 w-72 max-w-full" />
        <ShimmerBlock className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ShimmerBlock className="h-40 rounded-md" />
        <ShimmerBlock className="h-40 rounded-md" />
        <ShimmerBlock className="h-40 rounded-md" />
      </div>
      <ShimmerBlock className="h-64 rounded-md" />
      <span className="sr-only">Memuat konten...</span>
    </div>
  );
}

export function InboxSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Memuat Inbox Tinjauan">
      <ShimmerBlock className="h-16 w-full rounded-md" />
      <div className="flex flex-wrap justify-between gap-4">
        <div className="flex flex-col gap-2">
          <ShimmerBlock className="h-4 w-28" />
          <ShimmerBlock className="h-9 w-80 max-w-full" />
        </div>
        <ShimmerBlock className="h-10 w-52 rounded-full" />
      </div>
      <ShimmerBlock className="h-64 w-full rounded-md" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ShimmerBlock className="h-52 rounded-md" />
        <ShimmerBlock className="h-52 rounded-md" />
      </div>
      <span className="sr-only">Memuat daftar antrean Inbox...</span>
    </div>
  );
}

export function ObservabilitasSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Memuat Dasbor Observabilitas">
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-28" />
        <ShimmerBlock className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ShimmerBlock className="lg:col-span-5 h-56 rounded-md" />
        <ShimmerBlock className="lg:col-span-7 h-56 rounded-md" />
      </div>
      <ShimmerBlock className="h-64 w-full rounded-md" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ShimmerBlock className="h-36 rounded-md" />
        <ShimmerBlock className="h-36 rounded-md" />
      </div>
      <span className="sr-only">Memuat data telemetri...</span>
    </div>
  );
}

export function LedgerSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Memuat Scope Ledger">
      <div className="flex flex-wrap justify-between gap-4">
        <div className="flex flex-col gap-2">
          <ShimmerBlock className="h-4 w-28" />
          <ShimmerBlock className="h-9 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <ShimmerBlock className="h-10 w-40 rounded-full" />
          <ShimmerBlock className="h-10 w-28 rounded-full" />
        </div>
      </div>
      <ShimmerBlock className="h-14 w-full rounded-md" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ShimmerBlock className="lg:col-span-8 h-80 rounded-md" />
        <ShimmerBlock className="lg:col-span-4 h-80 rounded-md" />
      </div>
      <span className="sr-only">Memuat entri Scope Ledger...</span>
    </div>
  );
}

export function ConsentSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Memuat Consent Pelanggan">
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-40" />
        <ShimmerBlock className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <ShimmerBlock className="h-8 w-24 rounded-full" />
            <ShimmerBlock className="h-8 w-20 rounded-full" />
            <ShimmerBlock className="h-8 w-28 rounded-full" />
            <ShimmerBlock className="h-8 w-24 rounded-full" />
          </div>
          <ShimmerBlock className="h-72 rounded-md" />
        </div>
        <div className="lg:col-span-4 flex flex-col gap-4">
          <ShimmerBlock className="h-64 rounded-md" />
          <ShimmerBlock className="h-40 rounded-md" />
        </div>
      </div>
      <span className="sr-only">Memuat daftar consent pelanggan...</span>
    </div>
  );
}

export function IntentStudioSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Memuat Intent Studio">
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-28" />
        <ShimmerBlock className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <ShimmerBlock className="h-52 rounded-md" />
          <ShimmerBlock className="h-64 rounded-md" />
        </div>
        <div className="lg:col-span-5 flex flex-col gap-4">
          <ShimmerBlock className="h-56 rounded-md" />
          <ShimmerBlock className="h-72 rounded-md" />
        </div>
      </div>
      <span className="sr-only">Memuat aturan bisnis...</span>
    </div>
  );
}
