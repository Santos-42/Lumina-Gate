import { Loader2 } from 'lucide-react';

function ShimmerBlock({ className }: { className: string }) {
  return <div data-skeleton-block="true" className={`gr-skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

function SkeletonStatusHeader({ label }: { label: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#FDFBF7] border border-[#D9CBC2] w-fit shadow-sm">
      <Loader2 className="w-4 h-4 text-[#8A6828] animate-spin shrink-0" strokeWidth={2} aria-hidden="true" />
      <span className="font-label text-label-sm text-[#112250]">{label}</span>
    </div>
  );
}

export function PageFallbackSkeleton() {
  return (
    <div
      className="min-h-[60vh] max-w-[1360px] mx-auto px-4 sm:px-6 pt-20 sm:pt-[84px] pb-14 flex flex-col gap-5"
      role="status"
      aria-label="Memuat halaman ruang kerja"
    >
      <SkeletonStatusHeader label="Memuat ruang kerja Lumina Gate..." />
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-32" />
        <ShimmerBlock className="h-9 w-72 max-w-full" />
        <ShimmerBlock className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ShimmerBlock className="h-40 rounded-2xl" />
        <ShimmerBlock className="h-40 rounded-2xl" />
        <ShimmerBlock className="h-40 rounded-2xl" />
      </div>
      <ShimmerBlock className="h-64 rounded-2xl" />
    </div>
  );
}

export function InboxSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Memuat Inbox Tinjauan">
      <SkeletonStatusHeader label="Memuat antrean Inbox Tinjauan & status Gerbang Pra-Aksi..." />
      <ShimmerBlock className="h-24 w-full rounded-2xl" />
      <div className="flex flex-wrap justify-between gap-4">
        <div className="flex flex-col gap-2">
          <ShimmerBlock className="h-4 w-28" />
          <ShimmerBlock className="h-9 w-80 max-w-full" />
        </div>
        <ShimmerBlock className="h-11 w-56 rounded-full" />
      </div>
      <ShimmerBlock className="h-16 w-full rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ShimmerBlock className="h-56 rounded-2xl" />
        <ShimmerBlock className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}

export function ObservabilitasSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Memuat Dasbor Observabilitas">
      <SkeletonStatusHeader label="Menghitung distribusi 3-Tier & latensi gerbang..." />
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-28" />
        <ShimmerBlock className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ShimmerBlock className="lg:col-span-5 h-56 rounded-2xl" />
        <ShimmerBlock className="lg:col-span-7 h-56 rounded-2xl" />
      </div>
      <ShimmerBlock className="h-64 w-full rounded-2xl" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ShimmerBlock className="h-36 rounded-2xl" />
        <ShimmerBlock className="h-36 rounded-2xl" />
      </div>
    </div>
  );
}

export function LedgerSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Memuat Scope Ledger">
      <SkeletonStatusHeader label="Memuat catatan Scope Ledger & memverifikasi rantai SHA-256..." />
      <div className="flex flex-wrap justify-between gap-4">
        <div className="flex flex-col gap-2">
          <ShimmerBlock className="h-4 w-28" />
          <ShimmerBlock className="h-9 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <ShimmerBlock className="h-10 w-44 rounded-full" />
          <ShimmerBlock className="h-10 w-28 rounded-full" />
        </div>
      </div>
      <ShimmerBlock className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_390px] gap-5">
        <ShimmerBlock className="h-80 rounded-2xl" />
        <ShimmerBlock className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

export function ConsentSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Memuat Consent Pelanggan">
      <SkeletonStatusHeader label="Memuat status izin promosi UU PDP & daftar opt-out..." />
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-40" />
        <ShimmerBlock className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <ShimmerBlock className="h-9 w-24 rounded-xl" />
            <ShimmerBlock className="h-9 w-20 rounded-xl" />
            <ShimmerBlock className="h-9 w-28 rounded-xl" />
            <ShimmerBlock className="h-9 w-24 rounded-xl" />
          </div>
          <ShimmerBlock className="h-72 rounded-2xl" />
        </div>
        <div className="flex flex-col gap-4">
          <ShimmerBlock className="h-64 rounded-2xl" />
          <ShimmerBlock className="h-40 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function IntentStudioSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Memuat Intent Studio">
      <SkeletonStatusHeader label="Memuat versi aturan bisnis aktif & pratinjau skema JSON..." />
      <div className="flex flex-col gap-2">
        <ShimmerBlock className="h-4 w-28" />
        <ShimmerBlock className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_420px] gap-6">
        <div className="flex flex-col gap-4">
          <ShimmerBlock className="h-52 rounded-2xl" />
          <ShimmerBlock className="h-64 rounded-2xl" />
        </div>
        <div className="flex flex-col gap-4">
          <ShimmerBlock className="h-56 rounded-2xl" />
          <ShimmerBlock className="h-72 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
