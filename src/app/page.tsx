import { Beach } from "@/components/beach/Beach";

const DAY = ["morning", "midday", "afternoon", "golden", "dusk"];

export default function Home() {
  return (
    <>
      <Beach />
      <main className="pointer-events-none relative z-20">
        {DAY.map((time, i) => (
          <section key={time} data-day={time} className={i === 4 ? "h-[190svh]" : "h-[150svh]"}>
            {i === 0 && (
              <div className="mx-auto max-w-[1240px] px-6 pt-[14svh] md:px-[5vw]">
                <h1 className="font-serif text-[clamp(4rem,9vw,8.5rem)] leading-none tracking-[-0.02em]">
                  Daniel Su
                </h1>
              </div>
            )}
          </section>
        ))}
      </main>
    </>
  );
}
