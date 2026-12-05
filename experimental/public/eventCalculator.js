/**
 * Snippet 2 — Event Calculator
 * Responsable: Camila Betancourt Rico
 * Objetivo: Calcular el costo aproximado de organizar un evento.
 *
 * Módulo independiente con lógica pura exportable + controlador de interfaz
 * sin persistencia local (captura automática por API).
 */
(function (root) {
  'use strict';

  /**
   * Calcula el costo total estimado del evento.
   * Fórmula oficial del PRD: invitados * comida + decoracion + lugar.
   *
   * @param {number} invitados - Número de invitados.
   * @param {number} comida - Costo de comida por persona.
   * @param {number} decoracion - Costo total de decoración.
   * @param {number} lugar - Costo total del lugar.
   * @returns {number}
   */
  function calcularEvento(invitados, comida, decoracion, lugar) {
    const total = invitados * comida + decoracion + lugar;
    return total;
  }

  /**
   * Calcula el desglose completo de costos y participaciones porcentuales.
   * @param {number} invitados
   * @param {number} comida
   * @param {number} decoracion
   * @param {number} lugar
   * @returns {object}
   */
  function calcularDesgloseEvento(invitados, comida, decoracion, lugar) {
    const nInvitados = Number.isFinite(invitados) && invitados >= 0 ? invitados : 0;
    const cComida = Number.isFinite(comida) && comida >= 0 ? comida : 0;
    const cDecoracion = Number.isFinite(decoracion) && decoracion >= 0 ? decoracion : 0;
    const cLugar = Number.isFinite(lugar) && lugar >= 0 ? lugar : 0;

    const subtotalComida = nInvitados * cComida;
    const total = calcularEvento(nInvitados, cComida, cDecoracion, cLugar);
    const costoPorInvitado = nInvitados > 0 ? total / nInvitados : 0;

    return {
      invitados: nInvitados,
      comida: cComida,
      subtotalComida,
      decoracion: cDecoracion,
      lugar: cLugar,
      total,
      costoPorInvitado,
      porcentajes: {
        comida: total > 0 ? (subtotalComida / total) * 100 : 0,
        decoracion: total > 0 ? (cDecoracion / total) * 100 : 0,
        lugar: total > 0 ? (cLugar / total) * 100 : 0
      }
    };
  }

  /**
   * Inicializa la interfaz independiente del Event Calculator.
   * @param {object} [options]
   * @param {boolean} [options.startEmpty=false] - Iniciar con campos en blanco listos para capturar.
   * @param {function} [options.onChange] - Callback (desglose, meta) al actualizar el cálculo.
   * @param {function} [options.onApplyToBudget] - Acción opcional para enviar el total al Budget Planner.
   */
  function init(options = {}) {
    if (typeof document === 'undefined') return null;

    const Utils = root.Evently && root.Evently.Utils;
    if (!Utils) return null;

    const guestsInput = document.getElementById('ec-guests');
    const foodInput = document.getElementById('ec-food');
    const decorInput = document.getElementById('ec-decor');
    const venueInput = document.getElementById('ec-venue');

    const guestsError = document.getElementById('ec-guests-error');
    const foodError = document.getElementById('ec-food-error');
    const decorError = document.getElementById('ec-decor-error');
    const venueError = document.getElementById('ec-venue-error');
    const globalError = document.getElementById('ec-global-error');

    const totalOutput = document.getElementById('ec-total-cost');
    const perGuestOutput = document.getElementById('ec-per-guest');
    const foodSubtotalOutput = document.getElementById('ec-food-subtotal');
    const decorSubtotalOutput = document.getElementById('ec-decor-subtotal');
    const venueSubtotalOutput = document.getElementById('ec-venue-subtotal');

    const foodPctOutput = document.getElementById('ec-food-pct');
    const decorPctOutput = document.getElementById('ec-decor-pct');
    const venuePctOutput = document.getElementById('ec-venue-pct');

    const foodBar = document.getElementById('ec-bar-food');
    const decorBar = document.getElementById('ec-bar-decor');
    const venueBar = document.getElementById('ec-bar-venue');

    const presetContainer = document.getElementById('ec-guest-presets');
    const applyBudgetBtn = document.getElementById('ec-apply-budget');
    const resetBtn = document.getElementById('ec-reset-btn');
    const feedbackEl = document.getElementById('ec-feedback');

    if (!guestsInput || !foodInput || !decorInput || !venueInput) return null;

    const startEmpty = Boolean(options.startEmpty);
    let state = startEmpty
      ? { invitados: '', comida: '', decoracion: '', lugar: '' }
      : { invitados: 50, comida: 200, decoracion: 3000, lugar: 2000 };

    function syncInputs() {
      guestsInput.value = state.invitados === '' || state.invitados === null ? '' : String(state.invitados);
      foodInput.value = state.comida === '' || state.comida === null ? '' : String(state.comida);
      decorInput.value = state.decoracion === '' || state.decoracion === null ? '' : String(state.decoracion);
      venueInput.value = state.lugar === '' || state.lugar === null ? '' : String(state.lugar);
      updatePresetHighlight();
    }

    function updatePresetHighlight() {
      if (!presetContainer) return;
      const buttons = presetContainer.querySelectorAll('[data-guests]');
      buttons.forEach((btn) => {
        const isMatch = String(guestsInput.value).trim() === btn.dataset.guests;
        btn.classList.toggle('is-active', isMatch);
      });
    }

    function clearFieldErrors() {
      [
        [guestsInput, guestsError],
        [foodInput, foodError],
        [decorInput, decorError],
        [venueInput, venueError]
      ].forEach(([input, errEl]) => {
        input.classList.remove('is-invalid');
        if (errEl) errEl.textContent = '';
      });
      if (globalError) globalError.textContent = '';
    }

    function validateAll(requireAll = false) {
      const checks = {
        invitados: Utils.validateNumberInput(guestsInput.value, {
          label: 'El número de invitados',
          allowZero: true,
          integerOnly: true,
          required: requireAll
        }),
        comida: Utils.validateNumberInput(foodInput.value, {
          label: 'El costo de comida por persona',
          allowZero: true,
          required: requireAll
        }),
        decoracion: Utils.validateNumberInput(decorInput.value, {
          label: 'El costo de decoración',
          allowZero: true,
          required: requireAll
        }),
        lugar: Utils.validateNumberInput(venueInput.value, {
          label: 'El costo del lugar',
          allowZero: true,
          required: requireAll
        })
      };

      const fieldMap = [
        ['invitados', guestsInput, guestsError],
        ['comida', foodInput, foodError],
        ['decoracion', decorInput, decorError],
        ['lugar', venueInput, venueError]
      ];

      let allValid = true;
      fieldMap.forEach(([key, input, errEl]) => {
        const res = checks[key];
        if (!res.valid) {
          allValid = false;
          input.classList.add('is-invalid');
          if (errEl) errEl.textContent = res.error;
        } else {
          input.classList.remove('is-invalid');
          if (errEl) errEl.textContent = '';
        }
      });

      if (!allValid && globalError) {
        globalError.textContent = 'Corrige los campos marcados para actualizar el cálculo estimado.';
      } else if (globalError) {
        globalError.textContent = '';
      }

      const allFilled = [guestsInput, foodInput, decorInput, venueInput].every(
        (el) => String(el.value).trim() !== ''
      );

      return { allValid, allFilled, checks };
    }

    function render(source = 'programmatic') {
      updatePresetHighlight();
      const { allValid, allFilled, checks } = validateAll(false);

      if (!allValid) {
        if (applyBudgetBtn) applyBudgetBtn.disabled = true;
        return;
      }

      state = {
        invitados: guestsInput.value === '' ? '' : checks.invitados.value,
        comida: foodInput.value === '' ? '' : checks.comida.value,
        decoracion: decorInput.value === '' ? '' : checks.decoracion.value,
        lugar: venueInput.value === '' ? '' : checks.lugar.value
      };

      const numericValues = [
        checks.invitados.value,
        checks.comida.value,
        checks.decoracion.value,
        checks.lugar.value
      ];

      const desglose = calcularDesgloseEvento(...numericValues);

      totalOutput.textContent = Utils.formatCurrency(desglose.total);
      perGuestOutput.textContent =
        desglose.invitados > 0
          ? `${Utils.formatCurrency(desglose.costoPorInvitado)} por invitado`
          : 'Ingresa invitados para ver el promedio por persona';

      foodSubtotalOutput.textContent = Utils.formatCurrency(desglose.subtotalComida);
      decorSubtotalOutput.textContent = Utils.formatCurrency(desglose.decoracion);
      venueSubtotalOutput.textContent = Utils.formatCurrency(desglose.lugar);

      foodPctOutput.textContent = Utils.formatPercentage(desglose.porcentajes.comida);
      decorPctOutput.textContent = Utils.formatPercentage(desglose.porcentajes.decoracion);
      venuePctOutput.textContent = Utils.formatPercentage(desglose.porcentajes.lugar);

      if (foodBar) foodBar.style.width = `${desglose.porcentajes.comida}%`;
      if (decorBar) decorBar.style.width = `${desglose.porcentajes.decoracion}%`;
      if (venueBar) venueBar.style.width = `${desglose.porcentajes.lugar}%`;

      if (applyBudgetBtn) {
        applyBudgetBtn.disabled = desglose.total <= 0;
      }

      if (typeof options.onChange === 'function') {
        options.onChange(desglose, {
          source,
          isComplete: allFilled && allValid,
          values: allFilled ? numericValues : null,
          rawValues: [
            guestsInput.value === '' ? null : checks.invitados.value,
            foodInput.value === '' ? null : checks.comida.value,
            decorInput.value === '' ? null : checks.decoracion.value,
            venueInput.value === '' ? null : checks.lugar.value
          ]
        });
      }
    }

    [guestsInput, foodInput, decorInput, venueInput].forEach((input) => {
      input.addEventListener('input', () => {
        if (feedbackEl) feedbackEl.textContent = '';
        render('input');
      });
    });

    if (presetContainer) {
      presetContainer.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-guests]');
        if (!btn) return;
        guestsInput.value = btn.dataset.guests;
        if (feedbackEl) feedbackEl.textContent = '';
        render('preset');
      });
    }

    if (applyBudgetBtn) {
      applyBudgetBtn.addEventListener('click', () => {
        const desglose = calcularDesgloseEvento(
          Number(state.invitados) || 0,
          Number(state.comida) || 0,
          Number(state.decoracion) || 0,
          Number(state.lugar) || 0
        );
        if (desglose.total > 0 && typeof options.onApplyToBudget === 'function') {
          options.onApplyToBudget(desglose.total);
          if (feedbackEl) {
            feedbackEl.textContent = `Estimado de ${Utils.formatCurrency(desglose.total)} enviado a Budget Planner.`;
          }
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state = startEmpty
          ? { invitados: '', comida: '', decoracion: '', lugar: '' }
          : { invitados: 0, comida: 0, decoracion: 0, lugar: 0 };
        clearFieldErrors();
        if (feedbackEl) feedbackEl.textContent = '';
        syncInputs();
        render('reset');
      });
    }

    syncInputs();
    render('programmatic');

    return {
      loadDemo() {
        state = { invitados: 50, comida: 200, decoracion: 3000, lugar: 2000 };
        clearFieldErrors();
        if (feedbackEl) feedbackEl.textContent = '';
        syncInputs();
        render('programmatic');
      },
      reset() {
        state = startEmpty
          ? { invitados: '', comida: '', decoracion: '', lugar: '' }
          : { invitados: 0, comida: 0, decoracion: 0, lugar: 0 };
        clearFieldErrors();
        if (feedbackEl) feedbackEl.textContent = '';
        syncInputs();
        render('programmatic');
      },
      setValues(vals) {
        if (!Array.isArray(vals) || vals.length !== 4) return;
        state = {
          invitados: vals[0] === null || vals[0] === undefined ? '' : vals[0],
          comida: vals[1] === null || vals[1] === undefined ? '' : vals[1],
          decoracion: vals[2] === null || vals[2] === undefined ? '' : vals[2],
          lugar: vals[3] === null || vals[3] === undefined ? '' : vals[3]
        };
        clearFieldErrors();
        syncInputs();
        render('programmatic');
      },
      validateRequired() {
        const { allValid, allFilled, checks } = validateAll(true);
        if (!allValid || !allFilled) {
          return { valid: false, values: null };
        }
        return {
          valid: true,
          values: [
            checks.invitados.value,
            checks.comida.value,
            checks.decoracion.value,
            checks.lugar.value
          ]
        };
      },
      getDraftValues() {
        const { allValid, checks } = validateAll(false);
        if (!allValid) return null;
        return [
          guestsInput.value === '' ? null : checks.invitados.value,
          foodInput.value === '' ? null : checks.comida.value,
          decorInput.value === '' ? null : checks.decoracion.value,
          venueInput.value === '' ? null : checks.lugar.value
        ];
      },
      getSummary() {
        return calcularDesgloseEvento(
          Number(state.invitados) || 0,
          Number(state.comida) || 0,
          Number(state.decoracion) || 0,
          Number(state.lugar) || 0
        );
      }
    };
  }

  const EventCalculator = {
    calcularEvento,
    calcularDesgloseEvento,
    init
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = EventCalculator;
  } else {
    root.Evently = root.Evently || {};
    root.Evently.EventCalculator = EventCalculator;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
