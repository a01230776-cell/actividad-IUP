export const VERSION = 'v1.1';

const currencyFmt = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const tasks = [
  {
    id: 'birthday',
    shortTitle: 'Cumpleaños',
    title: '1. Planificar un cumpleaños',
    prompt:
      'Cotiza un cumpleaños para 40 invitados con comida de $180 por persona, decoración de $2,200 y lugar de $3,500. Después evalúa dos cambios posibles: subir a 50 invitados (con comida de $180) o mantener 40 invitados y mejorar la comida a $210 por persona.',
    steps: [
      'Calcula la cotización base (40 invitados, comida $180, decoración $2,200, lugar $3,500).',
      'Prueba los dos cambios propuestos y compara el costo total y el desglose.',
      'Deja configurada en la calculadora la opción más económica entre ambos cambios.'
    ],
    questions: [
      {
        id: 'base_total',
        type: 'number',
        label: 'Costo total de la cotización base (40 invitados, comida $180)',
        placeholder: 'Ej. 12900',
        step: '0.01'
      },
      {
        id: 'cheaper_change',
        type: 'choice',
        label: '¿Qué cambio resulta más económico en el costo total?',
        options: [
          { value: 'guests_50', label: 'Subir a 50 invitados con comida de $180' },
          { value: 'food_210', label: 'Mantener 40 invitados y subir comida a $210' },
          { value: 'equal', label: 'Ambos cambios cuestan lo mismo' }
        ]
      },
      {
        id: 'top_category',
        type: 'choice',
        label: 'En la opción más económica que dejaste configurada, ¿qué partida representa el mayor porcentaje?',
        options: [
          { value: 'food', label: 'Alimentos' },
          { value: 'decor', label: 'Decoración' },
          { value: 'venue', label: 'Lugar / Renta' }
        ]
      }
    ],
    expectedConfig: [40, 210, 2200, 3500],
    expectedAnswers: [12900, 'food_210', 'food']
  },
  {
    id: 'graduation',
    shortTitle: 'Graduación',
    title: '2. Planificar una graduación',
    prompt:
      'Organizas una graduación inicial para 120 invitados con comida de $320 por persona, decoración de $8,500 y lugar de $15,000. Para reducir costos, el comité propone bajar a 100 invitados y cambiar a un salón de $12,000 (manteniendo comida de $320 y decoración de $8,500).',
    steps: [
      'Calcula la cotización inicial de 120 invitados y anota su costo total.',
      'Configura la propuesta ajustada de 100 invitados y lugar de $12,000.',
      'Deja configurada en la calculadora la propuesta ajustada.'
    ],
    questions: [
      {
        id: 'total_savings',
        type: 'number',
        label: 'Ahorro total logrado con la propuesta ajustada respecto a la inicial (MXN)',
        placeholder: 'Ej. 9400',
        step: '0.01'
      },
      {
        id: 'main_driver',
        type: 'choice',
        label: '¿Qué ajuste genera la mayor parte del ahorro total?',
        options: [
          { value: 'guests_food', label: 'Reducir de 120 a 100 invitados en alimentos' },
          { value: 'venue', label: 'Cambiar a un lugar más económico' },
          { value: 'decor', label: 'Reducir el costo de decoración' }
        ]
      },
      {
        id: 'adjusted_per_guest',
        type: 'number',
        label: 'Costo promedio por invitado en la propuesta ajustada (MXN)',
        placeholder: 'Ej. 525',
        step: '0.01'
      }
    ],
    expectedConfig: [100, 320, 8500, 12000],
    expectedAnswers: [9400, 'guests_food', 525]
  },
  {
    id: 'guests',
    shortTitle: 'Invitados',
    title: '3. Ajustar el número de invitados',
    prompt:
      'Parte de un evento para 60 invitados con comida de $250 por persona, decoración de $4,000 y lugar de $6,000. Analiza cómo cambian los costos si el grupo sube a 85 invitados o si se reduce a 45 invitados manteniendo fijos los demás costos.',
    steps: [
      'Prueba primero 60 invitados, después 85 invitados y por último 45 invitados.',
      'Observa qué ocurre tanto con el costo total como con el promedio por invitado.',
      'Deja configurada en la calculadora la simulación con 45 invitados.'
    ],
    questions: [
      {
        id: 'increase_85',
        type: 'number',
        label: '¿En cuánto aumenta el costo total al pasar de 60 a 85 invitados? (MXN)',
        placeholder: 'Ej. 6250',
        step: '0.01'
      },
      {
        id: 'average_behavior',
        type: 'choice',
        label: 'Al bajar de 60 a 45 invitados, ¿por qué cambia así el costo promedio por invitado?',
        options: [
          { value: 'food_up', label: 'Aumenta porque la comida por persona sube de precio' },
          { value: 'fixed_split', label: 'Aumenta porque los costos fijos se dividen entre menos invitados' },
          { value: 'decreases', label: 'Disminuye al haber menos personas' }
        ]
      },
      {
        id: 'avg_45',
        type: 'number',
        label: 'Costo promedio por invitado con 45 invitados (2 decimales, MXN)',
        placeholder: 'Ej. 472.22',
        step: '0.01'
      }
    ],
    expectedConfig: [45, 250, 4000, 6000],
    expectedAnswers: [6250, 'fixed_split', 472.22]
  },
  {
    id: 'budget',
    shortTitle: 'Presupuesto',
    title: '4. Adaptar el evento al presupuesto',
    prompt:
      'Cuentas con un presupuesto máximo de $30,000 para 80 invitados. Tu cotización inicial contempla comida de $300 por persona, decoración de $4,000 y lugar de $7,000. No puedes reducir invitados, decoración ni lugar.',
    steps: [
      'Simula la cotización inicial con comida de $300 para revisar la diferencia contra tu presupuesto.',
      'Ajusta el costo de comida por persona hasta encontrar el monto máximo que permite gastar exactamente $30,000.',
      'Deja configurada en la calculadora esa cotización exacta de $30,000.'
    ],
    questions: [
      {
        id: 'budget_gap',
        type: 'choice',
        label: 'Con la cotización inicial de $300 por persona, ¿qué sucede frente al presupuesto de $30,000?',
        options: [
          { value: 'under', label: 'Alcanza y sobra presupuesto' },
          { value: 'over_5000', label: 'Se excede por $5,000' },
          { value: 'over_11000', label: 'Se excede por $11,000' },
          { value: 'exact', label: 'Queda exacto en $30,000' }
        ]
      },
      {
        id: 'max_food',
        type: 'number',
        label: 'Costo máximo de comida por persona para gastar exactamente $30,000 (MXN)',
        placeholder: 'Ej. 237.50',
        step: '0.01'
      },
      {
        id: 'menu_decision',
        type: 'choice',
        label: 'Si el proveedor solo ofrece menús cerrados de $250 o $230 por persona, ¿cuál deberías elegir?',
        options: [
          { value: 'menu_250', label: 'Menú de $250 por persona' },
          { value: 'menu_230', label: 'Menú de $230 por persona' },
          { value: 'either', label: 'Ambos cumplen el presupuesto de $30,000' }
        ]
      }
    ],
    expectedConfig: [80, 237.5, 4000, 7000],
    expectedAnswers: ['over_5000', 237.5, 'menu_230']
  },
  {
    id: 'quotes',
    shortTitle: 'Cotizaciones',
    title: '5. Comparar dos cotizaciones',
    prompt:
      'Evalúa dos proveedores: Cotización A (comida $280, decoración $5,000, lugar $8,000) y Cotización B (comida $310, decoración $3,500, lugar $6,000). Compara ambas opciones primero para 90 invitados y luego si el evento crece a 130 invitados.',
    steps: [
      'Simula la Cotización A y la Cotización B para 90 invitados.',
      'Simula ambas cotizaciones para 130 invitados y verifica cuál resulta más conveniente.',
      'Deja configurada en la calculadora la cotización que más conviene para 130 invitados.'
    ],
    questions: [
      {
        id: 'best_90',
        type: 'choice',
        label: 'Con 90 invitados, ¿qué cotización resulta más económica?',
        options: [
          { value: 'quote_a', label: 'Cotización A' },
          { value: 'quote_b', label: 'Cotización B' },
          { value: 'tie', label: 'Cuestan lo mismo' }
        ]
      },
      {
        id: 'best_130',
        type: 'choice',
        label: 'Si el evento crece a 130 invitados, ¿qué cotización conviene más?',
        options: [
          { value: 'quote_a', label: 'Cotización A' },
          { value: 'quote_b', label: 'Cotización B' },
          { value: 'tie', label: 'Cuestan lo mismo' }
        ]
      },
      {
        id: 'savings_130',
        type: 'number',
        label: '¿Cuánto ahorras al elegir la mejor cotización para 130 invitados? (MXN)',
        placeholder: 'Ej. 400',
        step: '0.01'
      }
    ],
    expectedConfig: [130, 280, 5000, 8000],
    expectedAnswers: ['quote_b', 'quote_a', 400]
  }
];

export function publicTask(i) {
  const { expectedConfig, expectedAnswers, ...task } = tasks[i];
  return task;
}

export function validateAnswers(i, answers) {
  const qs = tasks[i]?.questions;
  if (!qs || !Array.isArray(answers) || answers.length !== qs.length) return false;
  return qs.every((q, j) => {
    const val = answers[j];
    if (q.type === 'number') {
      return typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 1e12;
    }
    if (q.type === 'choice') {
      return typeof val === 'string' && q.options.some((o) => o.value === val);
    }
    return false;
  });
}

export function gradeConfig(i, calculatorValues) {
  const expected = tasks[i]?.expectedConfig;
  if (!expected || !Array.isArray(calculatorValues) || calculatorValues.length !== 4) return false;
  if (!calculatorValues.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)) return false;
  if (!Number.isInteger(calculatorValues[0]) || calculatorValues[0] !== expected[0]) return false;
  return calculatorValues.every((v, j) => Math.abs(v - expected[j]) < 0.011);
}

export function gradeDecision(i, answers) {
  if (!validateAnswers(i, answers)) return false;
  const qs = tasks[i].questions;
  const expected = tasks[i].expectedAnswers;
  return qs.every((q, j) => {
    if (q.type === 'number') {
      return Math.abs(answers[j] - expected[j]) < 0.011;
    }
    return answers[j] === expected[j];
  });
}

export function gradeTask(i, calculatorValues, answers) {
  const configCorrect = gradeConfig(i, calculatorValues);
  const decisionCorrect = gradeDecision(i, answers);
  return {
    configCorrect,
    decisionCorrect,
    correct: configCorrect && decisionCorrect
  };
}

export function formatAnswer(i, j, value) {
  const q = tasks[i]?.questions?.[j];
  if (!q) return String(value ?? '—');
  if (value === null || value === undefined || value === '') return 'Sin respuesta';
  if (q.type === 'choice') {
    const opt = q.options.find((o) => o.value === value);
    return opt ? opt.label : String(value);
  }
  return typeof value === 'number' && Number.isFinite(value) ? currencyFmt.format(value) : String(value);
}

export function formatConfig(values) {
  if (!Array.isArray(values) || values.length !== 4) return 'Sin configuración';
  const [g, f, d, v] = values;
  const total = g * f + d + v;
  return `${g} inv · comida ${currencyFmt.format(f)} · dec ${currencyFmt.format(d)} · lugar ${currencyFmt.format(v)} (Total ${currencyFmt.format(total)})`;
}
