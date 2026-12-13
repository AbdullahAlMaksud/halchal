import { useEffect, useState } from "react";

export default function Launch({ loaded }: { loaded: boolean }) {
  const [minimum, setMinimum] = useState(false),
    [expired, setExpired] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    const start = setTimeout(
      () => setMinimum(true),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 720,
    );
    const limit = setTimeout(() => setExpired(true), 4500);
    return () => {
      clearTimeout(start);
      clearTimeout(limit);
    };
  }, []);
  const leave = expired || (minimum && loaded);
  useEffect(() => {
    if (!leave) return;
    const timer = setTimeout(() => setDone(true), 250);
    return () => clearTimeout(timer);
  }, [leave]);
  if (done) return null;
  return (
    <div
      role="status"
      aria-label="হালচাল লোড হচ্ছে"
      className={"launch" + (leave ? " leaving" : "")}
    >
      <div className="launch-mark">
        <span className="launch-orbit" aria-hidden="true" />
        <img
          width="108"
          height="108"
          src="/halchal.svg"
          alt=""
          fetchPriority="high"
        />
      </div>
      <div className="launch-rule" aria-hidden="true">
        <i />
      </div>
    </div>
  );
}
