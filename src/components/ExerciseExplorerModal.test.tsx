// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ExerciseExplorerModal } from './ExerciseExplorerModal';

type ObserverRecord = {
  callback: IntersectionObserverCallback;
  elements: Element[];
};

function installMockIntersectionObserver() {
  const records: ObserverRecord[] = [];
  const Original = globalThis.IntersectionObserver;

  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = '';
    readonly scrollMargin: string = '';
    readonly thresholds: ReadonlyArray<number> = [];
    private record: ObserverRecord;

    constructor(callback: IntersectionObserverCallback) {
      this.record = { callback, elements: [] };
      records.push(this.record);
    }

    observe(target: Element) {
      this.record.elements.push(target);
    }

    unobserve(target: Element) {
      this.record.elements = this.record.elements.filter((el) => el !== target);
    }

    disconnect() {
      this.record.elements = [];
    }

    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  globalThis.IntersectionObserver =
    MockIntersectionObserver as unknown as typeof IntersectionObserver;

  const triggerIntersect = (target: Element) => {
    for (const rec of records) {
      if (rec.elements.includes(target)) {
        rec.callback(
          [{ isIntersecting: true, target } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      }
    }
  };

  return {
    records,
    triggerIntersect,
    restore: () => {
      globalThis.IntersectionObserver = Original;
    },
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ExerciseExplorerModal — Rediseño móvil 100dvh y rendimiento', () => {
  it('estructura 100dvh, encabezado compacto, botones >= 48 px, texto >= 12 px y tokens sin hex oscuros fijos en 360x640 y 412x915', () => {
    const viewports = [
      { width: 360, height: 640 },
      { width: 412, height: 915 },
    ];

    for (const vp of viewports) {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: vp.width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: vp.height });

      const { container, unmount } = render(
        <ExerciseExplorerModal onClose={vi.fn()} onSelectForGuide={vi.fn()} />
      );

      const modalContainer = screen.getByTestId('exercise-explorer-container');
      expect(modalContainer.className).toContain('h-[100dvh]');
      expect(modalContainer.className).not.toContain('max-h-[92vh]');

      const topBar = screen.getByTestId('explorer-top-bar');
      expect(topBar.textContent).toContain('Biblioteca');
      expect(screen.getByTestId('explorer-results-counter').textContent).toMatch(/\d+\s+ejercicios/);

      // El párrafo descriptivo largo queda oculto en móvil (hidden md:block)
      const desktopDesc = topBar.querySelector('p');
      expect(desktopDesc?.className).toContain('hidden');
      expect(desktopDesc?.className).toContain('md:block');

      // La lista ocupa todo el espacio restante con scroll propio y safe-area inferior
      const scrollList = screen.getByTestId('explorer-list-scroll');
      expect(scrollList.className).toContain('min-h-0');
      expect(scrollList.className).toContain('flex-1');
      expect(scrollList.className).toContain('overflow-y-auto');
      expect(scrollList.className).toContain('env(safe-area-inset-bottom)');

      // Los 4 selects NO están apilados en la pantalla principal (viven en la hoja inferior)
      expect(screen.queryByTestId('explorer-filters-sheet')).toBeNull();

      // Chips rápidos de grupos musculares visibles
      for (const label of ['Todos', 'Pecho', 'Espalda', 'Piernas', 'Hombros', 'Brazos', 'Core']) {
        expect(screen.getByRole('button', { name: label })).toBeTruthy();
      }

      // Botón Filtros >= 48 px y sin micro-texto (< 12 px) ni hex fijos oscuros
      expect(screen.getByTestId('explorer-open-filters-btn').className).toContain('min-h-[48px]');
      expect(
        container.querySelectorAll('[class*="text-[9px]"], [class*="text-[10px]"], [class*="text-[11px]"]').length
      ).toBe(0);
      expect(container.innerHTML).not.toContain('bg-[#0A0C0F]');
      expect(container.innerHTML).not.toContain('bg-[#13161B]');

      unmount();
    }
  });

  it('pagina de 24 en 24 con IntersectionObserver y carga esquemas visuales solo cuando la tarjeta es visible', () => {
    const io = installMockIntersectionObserver();
    try {
      render(<ExerciseExplorerModal onClose={vi.fn()} onSelectForGuide={vi.fn()} />);

      const list = screen.getByTestId('explorer-cards-list');
      const initialCards = list.querySelectorAll('article');
      expect(initialCards).toHaveLength(24);

      // El primer esquema no está cargado hasta que IntersectionObserver marca la miniatura como visible
      const firstThumb = initialCards[0].querySelector('[data-schematic-loaded]')!;
      expect(firstThumb.getAttribute('data-schematic-loaded')).toBe('false');

      act(() => {
        io.triggerIntersect(firstThumb);
      });
      expect(firstThumb.getAttribute('data-schematic-loaded')).toBe('true');

      // Al intersectar el centinela final se cargan los siguientes 24 ejercicios (total 48)
      const sentinel = screen.getByTestId('explorer-load-more-sentinel');
      act(() => {
        io.triggerIntersect(sentinel);
      });
      expect(screen.getByTestId('explorer-cards-list').querySelectorAll('article')).toHaveLength(48);
    } finally {
      io.restore();
    }
  });

  it('aplica debounce de 200 ms con esqueletos de carga y muestra estado vacío con "Quitar filtros"', () => {
    vi.useFakeTimers();
    render(<ExerciseExplorerModal onClose={vi.fn()} onSelectForGuide={vi.fn()} />);

    const input = screen.getByTestId('explorer-search-input');
    fireEvent.change(input, { target: { value: 'zzzz_no_existe_ejercicio' } });

    // Durante los 200 ms muestra esqueletos de carga
    expect(screen.getByTestId('explorer-loading-skeletons')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(210);
    });

    expect(screen.queryByTestId('explorer-loading-skeletons')).toBeNull();
    expect(screen.getByTestId('explorer-empty-state')).toBeTruthy();
    expect(screen.getByText(/Sin resultados/i)).toBeTruthy();

    // Quitar filtros limpia búsqueda y restaura la lista
    fireEvent.click(screen.getByTestId('explorer-clear-filters-empty'));
    expect(screen.queryByTestId('explorer-empty-state')).toBeNull();
    expect(screen.getByTestId('explorer-cards-list').querySelectorAll('article').length).toBe(24);
  });

  it('abre hoja inferior de Filtros con 4 criterios, muestra contador Filtros (n) y chips deslizables activos', () => {
    render(<ExerciseExplorerModal onClose={vi.fn()} onSelectForGuide={vi.fn()} />);

    fireEvent.click(screen.getByTestId('explorer-open-filters-btn'));
    expect(screen.getByTestId('explorer-filters-sheet')).toBeTruthy();

    // Cambia grupo muscular, equipamiento y dificultad
    fireEvent.change(screen.getByTestId('explorer-filter-muscle'), { target: { value: 'Pecho' } });
    fireEvent.change(screen.getByTestId('explorer-filter-equipment'), {
      target: { value: 'barra' },
    });
    fireEvent.change(screen.getByTestId('explorer-filter-difficulty'), {
      target: { value: 'intermedio' },
    });

    fireEvent.click(screen.getByTestId('explorer-filters-apply-btn'));
    expect(screen.queryByTestId('explorer-filters-sheet')).toBeNull();

    // Contador Filtros (3) y chips activos removibles
    expect(screen.getByTestId('explorer-open-filters-btn').textContent).toContain('Filtros (3)');
    expect(screen.getByTestId('explorer-active-chip-equipment')).toBeTruthy();
    expect(screen.getByTestId('explorer-active-chip-difficulty')).toBeTruthy();

    // Quitar un chip activo actualiza contador a Filtros (2)
    fireEvent.click(screen.getByTestId('explorer-active-chip-difficulty'));
    expect(screen.getByTestId('explorer-open-filters-btn').textContent).toContain('Filtros (2)');

    // Reabrir hoja y usar Limpiar + Aplicar vuelve a Filtros sin contador
    fireEvent.click(screen.getByTestId('explorer-open-filters-btn'));
    fireEvent.click(screen.getByTestId('explorer-filters-clear-btn'));
    fireEvent.click(screen.getByTestId('explorer-filters-apply-btn'));
    expect(screen.getByTestId('explorer-open-filters-btn').textContent?.trim()).toBe('Filtros');
  });

  it('al tocar una tarjeta abre la ficha completa en pantalla completa con botón Volver fijo y acciones funcionales', () => {
    const onSelectForGuide = vi.fn();
    const onAddExerciseToRoutine = vi.fn();

    render(
      <ExerciseExplorerModal
        onClose={vi.fn()}
        onSelectForGuide={onSelectForGuide}
        onAddExerciseToRoutine={onAddExerciseToRoutine}
      />
    );

    const firstCardButton = screen
      .getByTestId('explorer-cards-list')
      .querySelector('article button') as HTMLButtonElement;
    expect(firstCardButton).toBeTruthy();

    fireEvent.click(firstCardButton);

    // Vista de detalle completa con botón Volver fijo >= 48 px
    expect(screen.getByTestId('explorer-detail-view')).toBeTruthy();
    const backBtn = screen.getByTestId('explorer-detail-back-btn');
    expect(backBtn.textContent).toContain('Volver');
    expect(backBtn.className).toContain('min-h-[48px]');

    // Acciones de detalle
    fireEvent.click(screen.getByRole('button', { name: /Abrir guía 2D\/3D/i }));
    expect(onSelectForGuide).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Añadir a rutina/i }));
    expect(onAddExerciseToRoutine).toHaveBeenCalledTimes(1);

    // Volver regresa a la lista desplazable
    fireEvent.click(backBtn);
    expect(screen.queryByTestId('explorer-detail-view')).toBeNull();
    expect(screen.getByTestId('explorer-list-scroll')).toBeTruthy();
  });

  it('al abrir un ejercicio verificado en la Biblioteca muestra el visor 3D por defecto con selector Animación 3D, Anatomía 3D y Esquema 2D', () => {
    render(<ExerciseExplorerModal onClose={vi.fn()} onSelectForGuide={vi.fn()} />);

    const firstCardButton = screen
      .getByTestId('explorer-cards-list')
      .querySelector('article button') as HTMLButtonElement;
    fireEvent.click(firstCardButton);

    expect(screen.getByTestId('explorer-detail-visual-switcher')).toBeTruthy();
    expect(screen.getByTestId('explorer-3d-stage')).toBeTruthy();
    expect(screen.getByTestId('explorer-mode-3d-btn').getAttribute('aria-pressed')).toBe('true');

    // Cambiar a Anatomía 3D mantiene el visor 3D y muestra la leyenda de músculos implicados
    fireEvent.click(screen.getByTestId('explorer-mode-anatomy-btn'));
    expect(screen.getByTestId('explorer-mode-anatomy-btn').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('explorer-anatomy-3d-legend')).toBeTruthy();

    // Cambiar a Esquema 2D muestra el esquema biomecánico 2D
    fireEvent.click(screen.getByTestId('explorer-mode-2d-btn'));
    expect(screen.queryByTestId('explorer-3d-stage')).toBeNull();
    expect(screen.getAllByTestId('exercise-schematic-svg').length).toBeGreaterThan(0);
  });
});
