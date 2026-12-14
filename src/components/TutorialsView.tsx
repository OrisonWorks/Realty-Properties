import { Clock } from "lucide-react";
import { PageHeader, Card } from "@/components/ui";
import { tutorialSrc, type TutorialGroup } from "@/lib/tutorials";

const mins = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} sec`);

export function TutorialsView({ groups }: { groups: TutorialGroup[] }) {
  return (
    <>
      <PageHeader title="Help & Tutorials" subtitle="Short captioned videos showing how to do each task. Screens use demonstration data." />
      <div className="space-y-5">
        {groups.map((g) => (
          <Card key={g.key} title={g.title}>
            <p className="mb-4 text-sm text-muted">{g.blurb}</p>
            <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
              {g.items.map((t) => (
                <figure key={t.code} id={t.code} className="overflow-hidden rounded-lg ring-1 ring-line">
                  <video controls preload="metadata" playsInline className="aspect-video w-full bg-black" src={`${tutorialSrc(t)}#t=0.1`} />
                  <figcaption className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-brand">{t.title}</h3>
                      <span className="shrink-0 rounded bg-brand-light px-1.5 text-xs font-semibold text-brand">{t.code}</span>
                    </div>
                    <p className="text-sm text-ink/80">{t.summary}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted"><Clock className="h-3 w-3" /> {mins(t.seconds)}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
