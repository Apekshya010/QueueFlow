export function BrandLogo({ className = "h-8 w-auto" }: { className?: string }) {
  return <img src="/queueflow-logo.png?v=2" alt="QueueFlow" className={className} />;
}

export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return <img src="/queueflow-mark.png?v=2" alt="" className={className} />;
}
