import FlyerMaker from "@/components/flyer-maker";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
      <header className="mb-10 max-w-2xl text-center">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-yellow-400">
          21st Dec 2026 · 6PM
        </p>
        <h1 className="mt-3 text-4xl font-black uppercase leading-none tracking-tight sm:text-6xl">
          Palm City <span className="text-red-500">Concert</span>
        </h1>
        <p className="mt-4 text-neutral-400">
          Add your photo, download your flyer and let everyone know you&apos;ll
          be there.
        </p>
      </header>

      <FlyerMaker />
    </main>
  );
}
