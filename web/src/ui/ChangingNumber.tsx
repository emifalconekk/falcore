import { useEffect, useState } from 'react';
import { SLOW_MS } from '../lib/durations';

type Shown = { value: number; text: string; before: { value: number; text: string } | null };

/** A number that, when it changes, moves only its new digits: up if it rose, down if it fell. */
export function ChangingNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const text = format(value);
  const [shown, setShown] = useState<Shown>({ value, text, before: null });
  if (shown.text !== text) setShown({ value, text, before: { value: shown.value, text: shown.text } });
  const { before } = shown;
  useEffect(() => {
    if (!before) return;
    const timer = setTimeout(() => setShown((s) => ({ ...s, before: null })), SLOW_MS);
    return () => clearTimeout(timer);
  }, [before]);

  if (!before) return text;
  const aligned = before.text.length === text.length;
  return (
    <>
      {/* Split digits would be read one by one, so screen readers get the whole number. */}
      <span className="sr">{text}</span>
      <span key={text} className={value >= before.value ? 'digits' : 'digits falling'} aria-hidden="true">
        {aligned
          ? [...text].map((digit, i) => (digit === before.text[i] ? digit : <Digit key={i} was={before.text[i]!} now={digit} />))
          : <Digit was={before.text} now={text} />}
      </span>
    </>
  );
}

function Digit({ was, now }: { was: string; now: string }) {
  return <span className="digit"><span className="was">{was}</span><span className="now">{now}</span></span>;
}
