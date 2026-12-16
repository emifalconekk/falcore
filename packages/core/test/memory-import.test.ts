import { describe, expect, it } from 'vitest';
import { memoryFromMarkdown } from '../src/memory-import';

const DOC = `# Ana: cómo entreno

> Nota del documento, no un dato.

Texto suelto antes de la primera sección.

## Objetivo
- **10K sub-50** en octubre.
- Secundario: dormir mejor.

## Semana tipo
Los días de gimnasio **no se mueven**:

| Día | Gimnasio | Corrida |
|---|---|---|
| Lun | Pierna | — |
| Mié | — | **Calidad** |

## Reglas
1. **Chequear datos** antes de recomendar.
2. Autoridad asimétrica:
   - Para sumar carga, preguntar.
   - Para bajar carga, avisar.
`;

describe('memoryFromMarkdown', () => {
  it('turns each list item, paragraph and table of a section into one line under that section', () => {
    expect(memoryFromMarkdown(DOC)).toEqual([
      { category: 'Objetivo', text: '10K sub-50 en octubre.' },
      { category: 'Objetivo', text: 'Secundario: dormir mejor.' },
      { category: 'Semana tipo', text: 'Los días de gimnasio no se mueven:' },
      { category: 'Semana tipo', text: 'Lun: Gimnasio Pierna, Corrida —. Mié: Gimnasio —, Corrida Calidad.' },
      { category: 'Reglas', text: 'Chequear datos antes de recomendar.' },
      { category: 'Reglas', text: 'Autoridad asimétrica: Para sumar carga, preguntar. Para bajar carga, avisar.' },
    ]);
  });

  it('gives nothing for an empty document', () => {
    expect(memoryFromMarkdown('')).toEqual([]);
  });
});
