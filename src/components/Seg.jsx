import { useState } from 'react';

// Segmented control. options: [{ value, label, icon?, tip? }]
// tip: [title, body, advice, colour]
export default function Seg({ label, value, options, onChange, disabled }) {
  const [hover, setHover] = useState(null);
  return (
    <div role="group" aria-label={label} className="seg">
      {options.map((o) => {
        const tipId = o.tip ? `tip-${label}-${o.value}`.replace(/\s+/g, '-') : undefined;
        return (
          <div className="seg-item" key={o.value}>
            <button type="button" className="seg-btn" aria-pressed={value === o.value} disabled={disabled}
              aria-label={o.icon ? o.label : undefined} title={o.icon ? o.label : undefined}
              aria-describedby={tipId}
              onClick={() => value !== o.value && onChange(o.value)}
              onMouseEnter={() => setHover(o.value)} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(o.value)} onBlur={() => setHover(null)}>
              {o.icon || o.label}
            </button>
            {o.tip && hover === o.value && (
              <div role="tooltip" id={tipId} className="tip">
                <div className="tip-title">{o.tip[0]}</div>
                <div className="tip-body">{o.tip[1]}</div>
                <div className="tip-use" style={{ color: o.tip[3] ? `var(--${o.tip[3]})` : 'var(--muted)' }}>{o.tip[2]}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
