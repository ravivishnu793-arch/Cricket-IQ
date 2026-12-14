import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="prose prose-invert prose-sm max-w-none prose-p:my-2 prose-headings:font-display prose-headings:uppercase prose-th:text-primary">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: (p) => <div className="my-2 overflow-x-auto"><table {...p} /></div>,
          a: (p) => <a {...p} target="_blank" rel="noopener noreferrer" />,
        }}
      >{children}</ReactMarkdown>
    </div>
  );
}
