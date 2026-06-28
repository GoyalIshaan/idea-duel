"use client";

import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

const markdownComponents: Components = {
  a({ children, ...props }) {
    return (
      <a {...props} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
  table({ children }) {
    return <div className="markdown-table-wrap"><table>{children}</table></div>;
  },
  code({ className, children, ...props }) {
    const inline = !className;
    return inline ? (
      <code {...props}>{children}</code>
    ) : (
      <pre className="code-block"><code className={className}>{children}</code></pre>
    );
  }
};

export function MessageContent({ text, isStreaming }: { text: string; isStreaming: boolean }) {
  if (!text) {
    return (
      <div className="message-content message-content-streaming" aria-label="Waiting for first token">
        <span className="stream-cursor" />
      </div>
    );
  }

  return (
    <div className={isStreaming ? "message-content message-content-live" : "message-content"}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={markdownComponents}>
        {text}
      </ReactMarkdown>
      {isStreaming && <span className="inline-stream-cursor" aria-hidden="true" />}
    </div>
  );
}
