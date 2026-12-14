export default function Placeholder({ title, note }: { title: string; note?: string }) {
  return (
    <div className="glass-card rounded-lg p-6">
      <h1 className="text-xl text-glow">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{note ?? "Scaffolded. Implementation comes in the next stage."}</p>
    </div>
  );
}
