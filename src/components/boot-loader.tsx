/**
 * The first screen while the admin panel loads: the Krakye wordmark, its cap tossed over and over
 * as on the website's logo (krakye-web/src/components/logo.tsx). The animation is in globals.css.
 */
export function BootLoader() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--krakye-bg)]">
      <div role="status" aria-label="Loading Krakye" className="boot-logo flex flex-col items-center gap-5">
        <span className="inline-flex items-center gap-3 text-[#5e17eb]">
          <span className="text-[2.1rem] font-medium tracking-tight">Krakye</span>
          <span className="h-7 w-[2px] rounded bg-current" />
          <svg viewBox="0 0 64 48" className="boot-cap h-9 w-12 overflow-visible" aria-hidden="true">
            <path d="M32 6 62 18 32 30 2 18Z" fill="currentColor" />
            <path d="M14 23.5v11c0 4 8 7.5 18 7.5s18-3.5 18-7.5v-11L32 31Z" fill="currentColor" />
            <path
              d="M14 26.5 32 33.5 50 26.5"
              fill="none"
              stroke="var(--krakye-bg)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M32 18h17.5c1.5 0 2.5 1 2.5 2.5" fill="none" stroke="#f5a623" strokeWidth="2.6" strokeLinecap="round" />
            <g className="boot-tassel">
              <path d="M52 20.5V31" fill="none" stroke="#f5a623" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M52 30c-2.4 0-4 6-4.6 12h9.2C56 36 54.4 30 52 30Z" fill="#f5a623" />
            </g>
          </svg>
        </span>
        <span className="boot-shadow h-1.5 w-16 rounded-full bg-[#5e17eb]/15" aria-hidden="true" />
      </div>
    </main>
  );
}
