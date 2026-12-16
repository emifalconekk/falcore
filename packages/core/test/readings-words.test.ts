import { describe, expect, it } from 'vitest';
import { bodyBatteryReading, hrvReading, restingHrReading, sleepReading } from '../src/readings';

const all = [
  ...(['low', 'balanced', 'high'] as const).map(hrvReading),
  ...(['normal', 'elevated'] as const).map(restingHrReading),
  ...(['low', 'medium', 'good', 'high'] as const).map(bodyBatteryReading),
  ...[95, 85, 70, 40].map(sleepReading),
];

// Each sheet describes; whether to train hard is talked over with the coach, who sees everything together.
const ADVICE = /buen día|hac[eé]|si toca|calidad|entren|sesión|intensidad|movela|pod[eé]s|corrida|descansá|hablalo/i;

describe('the reading of each metric', () => {
  it('describes where the number sits, without training advice', () => {
    for (const [title, text] of all) {
      expect(title.length).toBeGreaterThan(0);
      expect(text, text).not.toMatch(ADVICE);
    }
  });

  it('says what a low HRV, a high resting HR or a low battery usually mean', () => {
    expect(hrvReading('low')).toEqual(['Por debajo de tu rango', expect.stringMatching(/^Suele pasar con cansancio/)]);
    expect(restingHrReading('elevated')[1]).toMatch(/Suele pasar con cansancio/);
    expect(bodyBatteryReading('low')[1]).toMatch(/suele/i);
  });

  it('names the sleep score as Garmin does', () => {
    expect([95, 85, 70, 40].map((s) => sleepReading(s)[0])).toEqual(['Excelente', 'Bueno', 'Regular', 'Malo']);
  });
});
