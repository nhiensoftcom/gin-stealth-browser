import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "./ui/button";

interface Props {
  text: string;
  label?: string;
}

export default function CopyButton({ text, label }: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button variant="outline" size="sm" onClick={handleCopy} className="h-8 text-xs gap-1.5">
      {copied ? (
        <>
          <Check size={13} className="text-emerald-500" />
          Copied!
        </>
      ) : (
        <>
          <Copy size={13} />
          {label || "Copy"}
        </>
      )}
    </Button>
  );
}
